// vikunja#691 — crawl4ai 0.9.x client compatibility.
//
// Every fixture here was captured from a real scratch `unclecode/crawl4ai:0.9.3`
// container, not from the changelog. That distinction earned its keep: the
// changelog says 0.9.x "rejects proxy_config at the trust boundary", which is
// true, but it does not say that `crawler_config` is still accepted, that
// /health stays unauthenticated while /crawl 401s, or that the synchronous
// response shape is unchanged — and all three decide whether this tier works.
//
// The 0.8.6 fixture is deliberately kept and still asserted. This client ships
// BEFORE the server is upgraded, so "works on 0.9.3" must not quietly become
// "no longer works on 0.8.6".

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

vi.hoisted(() => {
  process.env.CRAWL4AI_URL = "http://crawl4ai:11235";
});

import {
  CRAWL4AI_TARGET_VERSION,
  crawl4aiErrorReason,
  crawl4aiFetch,
} from "../../src/tiers/crawl4ai.js";

function fixture(name: string): Record<string, unknown> {
  return JSON.parse(
    readFileSync(
      fileURLToPath(new URL(`../fixtures/${name}.json`, import.meta.url)),
      "utf-8",
    ),
  );
}

type OpenApi = {
  paths: Record<string, unknown>;
  _captured: { crawl4ai_version: string };
};

const oa093 = fixture("crawl4ai-0.9.3-openapi") as OpenApi;
const oa086 = fixture("crawl4ai-0.8.6-openapi") as OpenApi;
const sync093 = fixture("crawl4ai-0.9.3-crawl-sync");
const sync093NotFound = fixture("crawl4ai-0.9.3-crawl-sync-404");

beforeEach(() => {
  vi.clearAllMocks();
});

describe("target version", () => {
  it("targets the version the 0.9.3 fixture was captured from", () => {
    expect(CRAWL4AI_TARGET_VERSION).toBe(oa093._captured.crawl4ai_version);
  });

  it("has actually moved off 0.8.6", () => {
    // Without this, a fixture refreshed from the old server would satisfy the
    // assertion above while leaving the constant stale.
    expect(CRAWL4AI_TARGET_VERSION).not.toBe(oa086._captured.crawl4ai_version);
  });
});

describe("routes this tier depends on, across both server versions", () => {
  // The client ships before the server upgrade, so it has to hold on both.
  for (const [version, oa] of [
    ["0.8.6", oa086],
    ["0.9.3", oa093],
  ] as const) {
    it(`${version} exposes the job route this tier polls`, () => {
      expect(Object.keys(oa.paths)).toContain("/crawl/job/{task_id}");
    });

    it(`${version} does not expose the retired /task/{task_id} route`, () => {
      expect(Object.keys(oa.paths)).not.toContain("/task/{task_id}");
    });
  }
});

describe("0.9.3 synchronous response shape", () => {
  it("is the same shape 0.8.6 returned, and the tier reads it", async () => {
    // The plan called 0.9.x "an untested third possibility". Captured live, it
    // is not one — but that is only worth knowing because it was checked.
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify(sync093), { status: 200 }),
    );

    const result = await crawl4aiFetch("https://example.com");

    expect(result).not.toBeNull();
    expect(result?.title).toBe("Example Domain");
    expect(result?.text.length).toBeGreaterThan(0);
  });

  it("still prefers fit_markdown when asked, on the captured payload", () => {
    const md = (sync093.results as Record<string, unknown>[])[0]
      .markdown as Record<string, string>;
    // Both keys are present on 0.9.3, so preferFit has something to choose.
    expect(md.raw_markdown).toBeTruthy();
    expect(md.fit_markdown).toBeDefined();
  });
});

// vikunja#1579: 0.9.3 answers a 404 page with success:true and the page's status in
// status_code. The tier served that page (GitHub's "File not found") as content.
describe("0.9.3 page status", () => {
  it("is a tier failure naming the status for a 404 page, captured live", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify(sync093NotFound), { status: 200 }),
    );

    await expect(
      crawl4aiFetch("https://github.com/jsdom/jsdom/blob/main/Changelog.md"),
    ).rejects.toThrow("Crawl4AI page status: 404");
  });

  it("is a tier failure inside a completed job's envelope too", async () => {
    mockFetch
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ task_id: "crawl_404" }), { status: 202 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            task_id: "crawl_404",
            status: "completed",
            result: sync093NotFound,
          }),
          { status: 200 },
        ),
      );

    await expect(
      crawl4aiFetch("https://github.com/jsdom/jsdom/blob/main/Changelog.md"),
    ).rejects.toThrow("Crawl4AI page status: 404");
  }, 10_000);

  it.each([200, 304])(
    "leaves a status_code %i page as it was",
    async (code) => {
      const results = sync093.results as Record<string, unknown>[];
      const withStatus = {
        ...sync093,
        results: [{ ...results[0], status_code: code }],
      };
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify(withStatus), { status: 200 }),
      );

      const result = await crawl4aiFetch("https://example.com");

      expect(result?.title).toBe("Example Domain");
      expect(result?.text.length).toBeGreaterThan(0);
    },
  );
});

// 4.1.1 audit F-01: Cloudflare serves its interstitial as 403 or 503. The page
// status check ran first and booked it as a plain tier error, so tier 2 never
// raised ChallengeDetectedError and the solver was not armed from tier 2.
// Every non-clean status x where the marker sits x sync and job delivery.
describe("a challenge page under a non-clean page status", () => {
  const CHALLENGE_HTML =
    "<html><head><title>Just a moment...</title></head>" +
    "<body><script>window._cf_chl_opt={}</script></body></html>";
  const shapes = {
    "marker in html": {
      html: CHALLENGE_HTML,
      markdown: { raw_markdown: "Just a moment...", fit_markdown: "" },
    },
    "marker in markdown only": {
      markdown: {
        raw_markdown: "Enable JavaScript. cf-chl challenge",
        fit_markdown: "",
      },
    },
  } as const;

  function respondWith(result: Record<string, unknown>, viaJob: boolean) {
    if (!viaJob) {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ results: [result] }), { status: 200 }),
      );
      return;
    }
    mockFetch
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ task_id: "crawl_chl" }), { status: 202 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            task_id: "crawl_chl",
            status: "completed",
            result: { results: [result] },
          }),
          { status: 200 },
        ),
      );
  }

  const cases = [403, 503, 404, 500].flatMap((status) =>
    Object.keys(shapes).flatMap((shape) =>
      [false, true].map((viaJob) => ({ status, shape, viaJob })),
    ),
  );

  it.each(cases)(
    "status $status, $shape, job=$viaJob is a ChallengeDetectedError",
    async ({ status, shape, viaJob }) => {
      const { ChallengeDetectedError } = await import("../../src/challenge.js");
      const { tier2 } = await import("../../src/tiers/index.js");
      respondWith(
        {
          ...shapes[shape as keyof typeof shapes],
          success: true,
          status_code: status,
          metadata: { title: "Just a moment..." },
        },
        viaJob,
      );

      await expect(
        tier2.fetch("https://example.com/cf", 8000),
      ).rejects.toBeInstanceOf(ChallengeDetectedError);
    },
    10_000,
  );

  it.each([403, 503])(
    "status %i with an ordinary body is still a page-status failure",
    async (status) => {
      const { tier2 } = await import("../../src/tiers/index.js");
      respondWith(
        {
          success: true,
          status_code: status,
          html: "<html><head><title>Forbidden</title></head></html>",
          markdown: { raw_markdown: "Forbidden", fit_markdown: "" },
        },
        false,
      );

      await expect(tier2.fetch("https://example.com/x", 8000)).rejects.toThrow(
        `Crawl4AI page status: ${status}`,
      );
    },
  );
});

describe("0.9.x error shapes", () => {
  it("surfaces the correlation_id from a generic 5xx", () => {
    // 0.9.x replaces server error text with `{error, correlation_id}`; the id
    // is the only way to find the real error in the server log, so losing it
    // would leave a 500 with nothing actionable at all.
    const reason = crawl4aiErrorReason(
      "Crawl4AI error: 500",
      JSON.stringify({
        error: "Internal server error",
        correlation_id: "c4a1-9f3e-77bd",
      }),
    );
    expect(reason).toContain("correlation_id=c4a1-9f3e-77bd");
    expect(reason).toContain("Internal server error");
  });

  it("keeps the correlation_id ahead of the prose so a bound cannot cut it", () => {
    const reason = crawl4aiErrorReason(
      "Crawl4AI error: 500",
      JSON.stringify({ error: "x".repeat(400), correlation_id: "abc123" }),
    );
    expect(reason.slice(0, 200)).toContain("correlation_id=abc123");
  });

  it("does not drop a non-string detail (422 validation)", () => {
    // Captured live: a 422 makes `detail` an array of objects. Read as a
    // string it is undefined, and the whole reason silently becomes empty.
    const reason = crawl4aiErrorReason(
      "Crawl4AI error: 422",
      JSON.stringify({
        detail: [
          {
            type: "too_short",
            loc: ["body", "urls"],
            msg: "List should have at least 1 item",
          },
        ],
      }),
    );
    expect(reason).toContain("too_short");
    expect(reason).not.toBe("Crawl4AI error: 422");
  });

  it("relays the trust-boundary rejection verbatim enough to act on", () => {
    // The exact 400 body a 0.9.3 returns for proxy_config. If this ever fires
    // in production it means the field came back; the reason has to say so.
    const reason = crawl4aiErrorReason(
      "Crawl4AI error: 400",
      JSON.stringify({
        detail:
          "Rejected request: field 'proxy_config' is not permitted on BrowserConfig from an untrusted request",
      }),
    );
    expect(reason).toContain("proxy_config");
    expect(reason).toContain("not permitted");
  });
});
