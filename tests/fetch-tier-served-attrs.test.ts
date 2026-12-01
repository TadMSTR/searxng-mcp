// fetch.tier_served / fetch.cache_hit on the `fetch` span (4.1.0).
//
// tier_served was on the NATS fetch.completed event only, so a trace could not
// say which tier served a page, and a cache hit (no tier span at all) left no
// marker. Every successful return now sets both attributes and reports them to
// the caller's onServed callback, which tool.fetch_url copies onto its span.
//
// Mock surface copied from fetch-challenge-gate.test.ts.

import { beforeEach, describe, expect, it, vi } from "vitest";

const spans = vi.hoisted(() => ({
  attrs: {} as Record<string, Record<string, unknown>[]>,
  opened: [] as string[],
}));

vi.mock("../src/config.js", () => ({
  FETCH_CACHE_TTL_SECONDS: 86400,
  WAYBACK_ENABLED: true,
  YOUTUBE_TRANSCRIPT_ENABLED: false,
  YOUTUBE_IGNORE_ROBOTS: false,
  REDDIT_FASTPATH_ENABLED: false,
  REDDIT_IGNORE_ROBOTS: false,
}));

vi.mock("node:dns/promises", () => ({
  lookup: () => Promise.resolve([{ address: "93.184.216.34", family: 4 }]),
}));

vi.mock("../src/cache.js", () => ({
  cacheGet: vi.fn().mockResolvedValue(null),
  cacheSet: vi.fn().mockResolvedValue(undefined),
  fetchCacheKey: (url: string) => `fetch:${url}`,
}));

vi.mock("../src/domains.js", () => ({
  getBlockList: vi.fn(() => []),
  urlMatchesDomain: vi.fn(() => false),
}));

vi.mock("../src/domain-db.js", () => ({
  recordTierAttempt: vi.fn().mockResolvedValue(undefined),
  recordPostExtractSample: vi.fn().mockResolvedValue(undefined),
  recordMetadataFetchAttempt: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../src/events.js", () => ({
  events: {
    fetchRequested: vi.fn(),
    fetchCompleted: vi.fn(),
    fetchTierMiss: vi.fn(),
    fetchTierSkipped: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("../src/observability.js", () => ({
  incCounter: vi.fn(),
  recordHistogram: vi.fn(),
  withSpan: (name: string, _attrs: unknown, fn: (s: unknown) => unknown) => {
    spans.opened.push(name);
    return fn({
      setAttributes: (a: Record<string, unknown>) => {
        spans.attrs[name] ??= [];
        spans.attrs[name].push(a);
      },
    });
  },
}));

vi.mock("../src/robots.js", () => ({
  checkRobots: vi.fn().mockResolvedValue({ allowed: true }),
}));

vi.mock("../src/hister.js", () => ({
  // histerConfigured returns TRUE so these tests keep exercising the same path
  // they did before the call-site guard was added: the guard passes, histerFetch
  // is called, and it misses. Mocking it false would make the fast path vanish
  // from every test in this file rather than miss in it.
  histerConfigured: vi.fn().mockReturnValue(true),
  histerFetch: vi.fn().mockResolvedValue(null),
}));

vi.mock("../src/kiwix.js", () => ({
  isKiwixHost: vi.fn(() => false),
  kiwixFetch: vi.fn().mockResolvedValue(null),
}));

vi.mock("../src/llms-txt.js", () => ({
  // isLlmsTxtDomain returns TRUE so these tests keep exercising the same path
  // they did before the call-site guard was added: the guard passes,
  // tryLlmsTxtFetch is called, and it misses. Mocking it false would make the
  // fast path vanish from every test in this file rather than miss in it, which
  // is a quieter kind of green.
  isLlmsTxtDomain: vi.fn().mockReturnValue(true),
  tryLlmsTxtFetch: vi.fn().mockResolvedValue(null),
}));

vi.mock("../src/content-type.js", () => ({
  probeStructuredContent: vi.fn().mockResolvedValue(null),
}));

vi.mock("../src/extractors/post-extract.js", () => ({
  postExtract: vi.fn(() => ({
    title: "t",
    text: "x",
    source: "baseline",
    jsonLdPresent: false,
  })),
}));

const tiers = vi.hoisted(() => ({
  tier1Fetch: vi.fn(),
  tier2Fetch: vi.fn(),
  tier3Fetch: vi.fn(),
}));
const { tier1Fetch, tier2Fetch, tier3Fetch } = tiers;

vi.mock("../src/routing.js", () => ({
  getTiers: vi.fn().mockResolvedValue({
    active: [
      { name: "tier1_firecrawl", slot: "tier1", fetch: tiers.tier1Fetch },
      { name: "tier2_crawl4ai", slot: "tier2", fetch: tiers.tier2Fetch },
      { name: "tier3_rawfetch", slot: "tier3", fetch: tiers.tier3Fetch },
    ],
    skipped: [],
  }),
  TIER_NAME: {},
}));

vi.mock("../src/tiers/index.js", () => ({
  fetchRawHtmlForMetadata: vi.fn().mockResolvedValue(null),
  githubFetch: vi.fn(),
  isGithubFastPathUrl: () => false,
  rawFetch: vi.fn(),
  solverFetch: vi.fn().mockResolvedValue(null),
  tier2: { name: "tier2_crawl4ai", slot: "tier2", fetch: vi.fn() },
  waybackFetch: vi.fn().mockResolvedValue(null),
}));

import { cacheGet, cacheSet } from "../src/cache.js";
import { events } from "../src/events.js";
import { type FetchServed, fetchPage } from "../src/fetch.js";

const URL_ = "https://docs.example.com/page";

beforeEach(() => {
  spans.attrs = {};
  spans.opened = [];
  vi.clearAllMocks();
  vi.mocked(cacheGet).mockResolvedValue(null);
  tier1Fetch.mockResolvedValue(null);
  tier2Fetch.mockResolvedValue(null);
  tier3Fetch.mockResolvedValue(null);
});

describe("fetch span: what served the page", () => {
  it("a cache hit is tier_served=cache, cache_hit=true", async () => {
    vi.mocked(cacheGet).mockResolvedValueOnce(
      JSON.stringify({ title: "C", url: URL_, text: "cached" }),
    );
    const seen: FetchServed[] = [];

    const r = await fetchPage(URL_, 8000, undefined, false, undefined, (s) =>
      seen.push(s),
    );

    expect(r.text).toBe("cached");
    expect(spans.attrs.fetch).toEqual([
      { "fetch.tier_served": "cache", "fetch.cache_hit": true },
    ]);
    expect(seen).toEqual([{ tierServed: "cache", cacheHit: true }]);
    // No tier ran, which is why the marker has to be on the fetch span.
    expect(tier1Fetch).not.toHaveBeenCalled();
  });

  it("a cascade hit names the tier, cache_hit=false, same as the event", async () => {
    tier1Fetch.mockResolvedValue(null);
    tier2Fetch.mockResolvedValue({ title: "T", url: URL_, text: "body" });
    const seen: FetchServed[] = [];

    await fetchPage(URL_, 8000, undefined, false, undefined, (s) =>
      seen.push(s),
    );

    expect(spans.attrs.fetch).toEqual([
      { "fetch.tier_served": "tier2_crawl4ai", "fetch.cache_hit": false },
    ]);
    expect(seen).toEqual([{ tierServed: "tier2_crawl4ai", cacheHit: false }]);
    expect(vi.mocked(events.fetchCompleted).mock.calls[0][0].tier_served).toBe(
      "tier2_crawl4ai",
    );
  });

  it("a failed fetch sets neither attribute and never calls onServed", async () => {
    const onServed = vi.fn();
    await expect(
      fetchPage(URL_, 8000, undefined, false, undefined, onServed),
    ).rejects.toThrow("All fetch tiers failed");
    expect(spans.attrs.fetch).toBeUndefined();
    expect(onServed).not.toHaveBeenCalled();
  });
});

// vikunja#1578, CR-02: an entry with a non-string `text` reported a cache hit, then
// threw on slice() and ran the live cascade, so onServed fired twice.
describe("fetch cache: a corrupt entry is a miss", () => {
  it.each([
    ["text is a number", JSON.stringify({ title: "C", url: URL_, text: 42 })],
    ["title is missing", JSON.stringify({ url: URL_, text: "cached" })],
    ["not an object", JSON.stringify("cached")],
    ["null", "null"],
    ["not JSON", "{"],
  ])("%s: one onServed, cache_hit=false, the live result", async (_n, raw) => {
    vi.mocked(cacheGet).mockResolvedValueOnce(raw);
    tier1Fetch.mockResolvedValue({ title: "T", url: URL_, text: "live body" });
    const seen: FetchServed[] = [];

    const r = await fetchPage(URL_, 8000, undefined, false, undefined, (s) =>
      seen.push(s),
    );

    expect(r.text).toBe("live body");
    expect(seen).toEqual([{ tierServed: "tier1_firecrawl", cacheHit: false }]);
    expect(spans.attrs.fetch).toEqual([
      { "fetch.tier_served": "tier1_firecrawl", "fetch.cache_hit": false },
    ]);
    // The live result replaces the corrupt entry.
    expect(vi.mocked(cacheSet)).toHaveBeenCalledOnce();
  });
});

// vikunja#1578, F-05/CR-01: observers ran inside the success paths' try blocks.
describe("fetch observers cannot change the outcome", () => {
  const throwing = () => {
    throw new Error("observer bug");
  };

  it("a throwing onServed on a cache hit: served once from cache, no refetch", async () => {
    vi.mocked(cacheGet).mockResolvedValueOnce(
      JSON.stringify({ title: "C", url: URL_, text: "cached" }),
    );
    const onServed = vi.fn(throwing);

    const r = await fetchPage(
      URL_,
      8000,
      undefined,
      false,
      undefined,
      onServed,
    );

    expect(r.text).toBe("cached");
    expect(onServed).toHaveBeenCalledOnce();
    expect(tier1Fetch).not.toHaveBeenCalled();
  });

  it("a throwing onServed on a cascade hit: the page is still served", async () => {
    tier2Fetch.mockResolvedValue({ title: "T", url: URL_, text: "body" });
    const onServed = vi.fn(throwing);

    const r = await fetchPage(
      URL_,
      8000,
      undefined,
      false,
      undefined,
      onServed,
    );

    expect(r.text).toBe("body");
    expect(onServed).toHaveBeenCalledOnce();
  });

  it("a throwing event publisher neither fails the fetch nor silences onServed", async () => {
    vi.mocked(events.fetchCompleted).mockImplementationOnce(throwing);
    tier2Fetch.mockResolvedValue({ title: "T", url: URL_, text: "body" });
    const seen: FetchServed[] = [];

    await fetchPage(URL_, 8000, undefined, false, undefined, (s) =>
      seen.push(s),
    );

    expect(seen).toEqual([{ tierServed: "tier2_crawl4ai", cacheHit: false }]);
  });
});

// vikunja#1578, CR-05: post_extract opened its span when neither source had HTML.
describe("post_extract span wraps extraction only", () => {
  it("opens no post_extract span when there is no HTML", async () => {
    tier1Fetch.mockResolvedValue({ title: "T", url: URL_, text: "plain" });

    const r = await fetchPage(URL_);

    expect(r.text).toBe("plain");
    expect(spans.opened).not.toContain("post_extract");
  });

  it("opens it when the tier returned HTML", async () => {
    tier1Fetch.mockResolvedValue({
      title: "T",
      url: URL_,
      text: "plain",
      html: "<p>plain</p>",
    });

    await fetchPage(URL_);

    expect(spans.opened).toContain("post_extract");
  });
});
