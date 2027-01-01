# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

CI, documentation and repository metadata only; nothing in the images or the server changes.

### Fixed

- **The full-history secret scan had been red on every scheduled run since 2026-09-27,
  and nothing reported it.** It found two upstream git commit SHAs quoted in comment lines
  of the vendored EasyList (`docker/playwright-adblock/lists/easylist.txt`), which
  gitleaks' default `sourcegraph-access-token` rule reports. They are not credentials.
  `.gitleaks.toml` now exempts those exact values in the three commits that hold them
  (`condition = "AND"`); the same value on any other commit is still reported.
- **`.gitleaks.toml`'s allowlist reached every default rule.** It was a global
  `[allowlist]` holding `'''\$\{.*\}'''`, under which a private key whose body contained
  `${` scanned clean (measured, gitleaks 8.30.1). It is now an `[[allowlists]]` entry
  scoped by `targetRules` to this repo's three homelab rules, with `regexTarget =
  "secret"`, the `${…}` entry and the two IP placeholders gone.
- **The history scan now reads everything public.** `--log-opts="--all --full-history -m
  --text"` adds merge resolutions (`-m`) and paths git would diff as binary (`--text`),
  and every PR head is fetched first: GitHub keeps `refs/pull/<n>/head` after a branch is
  deleted. It runs on every push to `main` and every pull request as well as weekly, so a
  secret committed and removed inside a PR is caught before the PR merges, not after.

### Added

- **`gitleaks-selftest.sh` probes the default rules and the history scan.** A synthetic
  private key holding `${`, and one holding a placeholder, must each be reported by
  `private-key`. The workflow's history command and PR-head fetch are asserted exactly.
  A homelab-rule value under a `-diff` path must be found by the history scan, and a
  control without `--text` must miss it. Each exempt EasyList value is planted on a fresh
  commit, where it must be reported, and on a listed one, where it must not. It also fails
  on a suppression the scanned tree chooses for itself: gitleaks' inline allow marker
  anywhere in history, or a root `.gitleaksignore`. Its scratch directory now comes from
  `mktemp -d` rather than a PID-based name.
- **The self-test proves `-m` and the history job's shape.** A value that exists only in
  a hand-resolved merge conflict must be found by the history scan, and a control without
  `-m` must miss it. The PR-head fetch, the self-test and the scan must all sit inside the
  `history` job, in that order (the fetch first, so the inline-marker search sees every
  PR head), and that job may carry no `if:`, `continue-on-error:` or `shell:` key.
- **Dependabot `docker` ecosystem** for all five Dockerfiles (`/` and the four under
  `docker/`), weekly, majors ignored (repo standard F14).

### Changed

- **docs: README cut to the repo README standard (2,609 → 581 words, the checker's count).** The long
  Quick Start (the SearXNG-only run, the compose ladder, the container and companion images)
  moved to `docs/deployment.md`; the comparison table to a new, dated `docs/comparison.md`;
  the MCP Resources to `docs/tools.md`; the fetch-cascade notes, metrics, span attributes and
  trace-context rule to `docs/architecture.md`, whose cascade diagram is replaced by the
  README's newer one (it had lost the GitHub fallback edges). The README gains a small
  diagram, a Non-goals section and the generated badge row (the static MIT badge becomes the
  GitHub-read License badge, plus the Scorecard badge). The four extra H1s in `docs/` are H2s
  now, with their sections one level down; every anchor is unchanged. Adds a `docs-lint`
  workflow (markdownlint and an offline lychee link check) and `.markdownlint-cli2.yaml`.
  Two example compose comments and a test comment pointed at README sections that moved to
  `docs/` in 3.24.0; they point at the docs pages now.
- **docs: the README tagline no longer says "No cloud APIs".** It says no third-party search or
  LLM API, which is accurate: the fetch paths call GitHub, YouTube, Reddit, the Wayback
  Machine and the adblock list host.

- **Dependabot github-actions** has an explicit `open-pull-requests-limit` (2, one per
  version group), and a `codeql-action` / `codeql-action-security` group pair above the
  `*` pair, so CodeQL's subpaths move together and apart from the rest (repo standard F10).
- **`.coderabbit.yaml` sets `inheritance: true`** (repo standard F9). The keys it already
  set (automatic review off, review status off) still win over the organization's.

## [4.1.1] - 2026-12-01

A deleted GitHub file is an error again instead of GitHub's "File not found" page, Crawl4AI
pages with an error status are no longer served as content, five span and observer fixes
deferred from 4.1.0, and the `@nats-io` packages updated together. The MCP tool surface is
unchanged.

### Fixed

- **A deleted GitHub file served GitHub's 404 page as its content** (vikunja#1579). Since 4.1.0 a
  `blob` or `raw.githubusercontent.com` URL whose fast path failed fell back to the cascade,
  and tier 2 returned GitHub's "File not found" page as a successful fetch and cached it. A
  fast-path **404 or 410** is now final: the fetch fails with the cause
  (`GitHub fast-path fetch failed: GitHub raw fetch error: 404 Not Found`) and nothing is
  cached. The fallback stays for 403, 429, 5xx, timeouts and network errors.
- **Crawl4AI served error pages as content.** 0.9.3 reports a 404 page as a successful crawl
  with the page's own status in `status_code`. The tier now fails a page whose status is not
  2xx or 304, with the reason `Crawl4AI page status: <code>`, the same rule Firecrawl v2's
  tier already applied. A Cloudflare challenge page served as 403 or 503 is still detected
  as a challenge first, so it arms the solver as before.
- **Spans opened where no work ran** (vikunja#1578): `solver_byparr` when the solver is disabled
  (it is no longer attempted at all, so it also leaves the error list), `post_extract` when
  there is no HTML to extract, and `rerank` when `RERANKER_URL` is empty.
- **An empty rerank pool recorded `rerank.applied=true`** although no request is sent. It
  records `rerank.applied=false` now.
- **A throwing observer could change a result** (vikunja#1578). Fetch's `fetch.completed` event,
  span attributes and `onServed` callback, and the reranker's span attributes and histogram,
  each run guarded: a throw is logged and dropped. Before, a throw turned a cache hit into a
  refetch, a served page into an error, or a successful rerank into SearXNG order.
- **A corrupt fetch-cache entry reported a cache hit** (vikunja#1578) before failing and fetching
  live, so `onServed` fired twice. An entry whose `title`, `url` or `text` is not a string is
  now a cache miss.

Span counts change with these fixes: fewer `solver_byparr`, `post_extract` and `rerank` spans
for the same traffic. Compare tier rates across the 4.1.1 roll as ratios, not raw span counts.

### Changed

- `@nats-io/nats-core` and `@nats-io/transport-node` 3.5.0, together. Bumped apart they
  install two copies of nats-core and fail the type check; Dependabot now groups `@nats-io/*`
  (`nats` and `nats-security`), as it does `@opentelemetry/*`.
- Dev dependencies: biome 2.6.9, vitest and @vitest/coverage-v8 5.1.2, vite 8.4.0,
  fast-check 4.11.0, @types/node 22.20.7. CI actions: codeql-action 4.39.4,
  scorecard-action 2.6.0.
- Vendored EasyList/EasyPrivacy lists refreshed (playwright-adblock image).
- **`pnpm.overrides`: `cross-spawn` `>=7.1.2 <8`** (GHSA-ghv9-86vm-4v8m, command injection
  when spawning batch files on Windows; reached through the MCP SDK). The server runs on
  Linux, but `pnpm audit --prod` fails CI on it. Bounded below the next major, like the other
  floors. 7.1.2 is younger than the three-day `minimumReleaseAge`, so it is listed in
  `minimumReleaseAgeExclude` as `cross-spawn@7.1.2` until it ages (2026-12-02).

## [4.1.0] - 2026-11-20

Metrics and span attributes that show which tools are used, which fetch tier serves each page,
how often each fallback fires and what the reranker scores; crawl metrics and tool errors that
were being dropped; and a GitHub fast path that says why it failed. The MCP tool surface is
unchanged.

### Added

- **Metrics:** `searxng_crawl_total{strategy, outcome}`,
  `searxng_crawl_duration_seconds{strategy, cached}`, `searxng_degrade_total{component, reason}`
  (reranker and LLM expand/summarize fallbacks, counted on every occurrence while the log line
  stays throttled), and `searxng_rerank_top_score` (raw relevance of the best candidate per
  reranked search, buckets 0 to 1 in tenths). The README has a table of every metric.
- **Span attributes:** `fetch.tier_served` and `fetch.cache_hit` on `fetch` and
  `tool.fetch_url`, including cache hits, which have no tier span; `rerank.applied`,
  `rerank.returned`, `rerank.top_score`, `rerank.min_returned_score` and
  `rerank.dropped_by_min_score` on `rerank`; `search.result_count` on the search tools.
- **W3C trace context:** over the HTTP transport, a request's `traceparent` (and
  `tracestate`) becomes the parent of `tool.*`, so a calling client's trace and the server's
  join up. With `SEARXNG_MCP_AUTH_TOKEN` set it is read only after the bearer check; with no
  token set, the transport has no bearer check and any caller's header is accepted. The
  caller's sampled flag is honoured: an unsampled (`-00`) parent means no server spans are
  exported for that request (metrics, events and logs still record it). Baggage is ignored, and
  a missing or malformed header starts a new trace.

### Fixed

- **Crawl metrics were never exported.** `crawl_site` wrote to a counter and two histograms
  that were never created, and nothing failed. Instrument names are now a closed set, so a
  name that is not created doesn't compile, and a test checks that every instrument reaches the
  exporter. The per-call crawl histogram is `searxng_crawl_duration_seconds`; it counts
  completed calls, and a call that throws is counted only in `searxng_errors_total`.
- **`searxng_errors_total` counted only search failures.** Every tool's failure is counted
  now, once, with `tool`, `stage` and `error_type` (the error class name, never the message).
  Pages that failed inside `search_and_fetch` / `search_and_summarize` count as
  `stage="fetch"`, and a `crawl_site` where every strategy failed counts as `stage="crawl"`.
  The `searxng_search_total` and `searxng_search_duration_seconds` labels are unchanged.
- **The GitHub fast path dropped its failure cause and never fell back.** A failure said only
  `GitHub fast-path fetch failed`, so a file deleted upstream looked like a token or URL
  problem. The error and the `searxng.error` event now carry the reason (for example
  `GitHub raw fetch error: 404 Not Found`). `github.com/…/blob/…` and
  `raw.githubusercontent.com` URLs now fall back to the normal fetch cascade when the fast path
  fails, and the cascade's error lists the GitHub reason first. Repo root, tree, release and
  `api.github.com` URLs still fail outright, now with the reason. A file URL that falls back
  goes to every cascade tier, so with `WAYBACK_ENABLED` it now reaches the archive.org lookup
  too.
- **`url=` log lines carried the caller's raw URL.** Every fetch log line now writes it with
  URL credentials redacted and line breaks collapsed, as the crawl log lines already did, so a
  URL carrying userinfo or an embedded CR/LF can't put a password or a forged line in the log.
- **A successful Firecrawl crawl counted twice in `searxng_crawl_total`** (as `hit` and as
  `success`). It counts once, as `hit`.

### Changed

- `@ghostery/adblocker` and `@ghostery/adblocker-playwright` 2.20.3 (adblock-proxy,
  playwright-adblock and the root dev dependency together).

## [4.0.0] - 2026-11-19

Dependency majors (OpenTelemetry, jsdom, vitest), the Node versions they require, and two fixes
to the container images: the main image now ships `domains.json`, and adblock-proxy retries a
failed startup load instead of running unfiltered for a week. The MCP tool surface is unchanged.

### Breaking

- **Node `^22.22.2 || ^24.15.0 || >=26.0.0` is required** (`engines.node`). Node 20 is
  dropped: it reached end of life in April 2026, and jsdom 31 and the OpenTelemetry SDK no
  longer support it. Node 25 is excluded too, because jsdom 31 refuses it. CI tests Node 22
  and 24.
- **The container images run Node 24** (`node:24-alpine`, digest-pinned): the main image and
  adblock-proxy. playwright-adblock keeps the Firecrawl renderer's own base.

### Changed

- **OpenTelemetry JS SDK 0.301 / sdk-metrics 3 / api 1.10.** Two visible effects:
  - spans and metrics carry the SDK's default `os.*` resource attributes and a
    `service.instance.id`, a random UUID that changes on every process start. Group by
    `service.name` for continuity across restarts, or set `OTEL_RESOURCE_ATTRIBUTES` to pin
    an instance id;
  - the OTLP HTTP exporters still ignore `HTTP_PROXY`, `HTTPS_PROXY` and `NO_PROXY`: telemetry
    always goes straight to the collector. See docs/architecture.md, "Observability (opt-in)".
- **jsdom 31.** Extraction is unchanged: scripts still don't run and subresources still aren't
  loaded. jsdom 31 carries its own undici 8 for its resource loader, which this server never
  enables. The SSRF guard's dispatcher stays on the server's own undici 7.x.
- **vitest 5** (development only). Coverage moved by less than 0.1 point.
- Every other dependency to its latest release in range, including undici 7.30.2.
- **pnpm installs hold to a three-day `minimumReleaseAge`** (`pnpm-workspace.yaml`). A relock
  had picked up a release only hours old, and Dependabot's npm updates, which re-check the
  lockfile against their own release-age window, failed until it aged out.

### Fixed

- **The container image shipped without `domains.json`.** The llms.txt allowlist, the
  boost/block lists and the domain profiles were empty in every container, so the llms.txt
  fast path never ran. The file is now at `/app/domains.json`. On load the server logs
  `domains: llms_txt=N boost=N block=N profiles=N`, or a `WARNING` naming the path and the
  reason if the file can't be read or parsed. A missing file is still not fatal. The image smoke
  tests in CI and before publishing check for the counts line, so an image without the file
  can't be published.
- **A malformed `domains.json` broke searches instead of being refused.** A top level that
  is `null`, an array or a bare value left the server with a null config, and a wrong-typed
  field (`"boost": 5`, a profile that isn't an object) loaded and then threw on every search.
  Both are now refused at load with a `WARNING` naming the field, and the previous config is
  kept (at startup, the empty one). A failed hot reload keeps the last good config.
- **adblock-proxy ran unfiltered for up to a week after a failed startup load.** With no rule
  set, it now retries after 1, 2, 4, 8 and 16 minutes, then every `ADBLOCK_RETRY_MAX_MINUTES`,
  until a load succeeds, logging one line per retry. A failed scheduled refresh is unchanged:
  the previous rule set keeps filtering. A retry that comes due after a scheduled refresh has
  already loaded the filters does nothing, rather than downloading every list again. A partial
  startup load (one list fetched) is not retried; it stays partial until the next refresh.

### Added

- **`ADBLOCK_RETRY_MAX_MINUTES`** (adblock-proxy, default `30`): the cap on the startup retry
  delay. It must be a whole number from 1 to 1440. Anything else uses the default and logs a
  warning.
- **`verify-ssrf-guard.sh --image <ref>`** tests a published playwright-adblock image as
  pulled (`repo:tag@sha256:...`), without tagging anything onto it. Build mode now refuses a
  registry-qualified or digest reference, so a source build can't take the published image's
  local tag. The publish workflow builds under a plain local tag and tags it onto the registry
  name only at push. Its cleanup now always runs to the end after an early failure, and its
  header states the exit codes accurately: exit 1 covers both a failed assertion and a failed
  infrastructure step, and the `FAIL:` lines tell them apart.
- **A test that sends the SSRF guard's dispatcher through Node's built-in `fetch`** against a
  local server, directly and through a redirect hop, on every CI Node version. The guard is an
  npm-undici `Agent`, and the built-in `fetch` is Node's own bundled undici, which changes with
  the Node line. Before this, nothing would have noticed if a Node or undici upgrade stopped
  `fetch` honouring the guard.
- **A test that runs the OpenTelemetry setup against the real SDK** and a local OTLP endpoint.
  The other OTel tests mock the SDK, and a failed init is only logged, so before this an SDK
  change that broke the setup would have passed CI and turned tracing off.
- **A test that jsdom, built as the server builds it, fetches nothing and runs no script**,
  with a control that shows the test can see both. jsdom's resource loader uses its own undici,
  outside the SSRF guard, so a jsdom release that changed either default, or a call site that
  enabled resources or scripts, now fails CI.
- **Dependabot covers the `docker/adblock-proxy` and `docker/playwright-adblock` npm
  projects**, which have their own lockfiles outside the pnpm workspace.

## [3.32.0] - 2026-11-17

Fixes several places that reported success while doing nothing, gives adblock-proxy a health
endpoint, and checks the compose examples in CI.

### Added

- **adblock-proxy `GET /health`.** `200` with `{"status":"ok","network_filters":N,...}` once
  a rule set with network filters is loaded, `503` with `"status":"no_filters"` otherwise, and
  `503` with `"status":"stale"` once the rule set in use is older than two refresh intervals
  (refreshes keep failing). The body also reports how many lists the rule set came from and
  whether the latest load succeeded. A rule set missing some configured lists reports `200` with
  `"status":"partial"`, never `ok`. Only an origin-form request for exactly `/health` is
  answered locally. A proxied `http://<host>/health` is an ordinary proxy request. The image has
  a `HEALTHCHECK` on it (Node, since the image has no curl), and the standalone compose file
  repeats it. See `docker/adblock-proxy/README.md`.
- **The adblock list refresh workflow opens an issue when it fails** ("Adblock list refresh
  failing"), or comments on the open one. It failed every week for two months unnoticed.

### Fixed

- **adblock-proxy logged `(undefined rules)` on every start.** It now logs the network and
  cosmetic filter counts and each list's fetched size.
- **adblock-proxy installed an empty rule set as if it were a good one.** If every list
  failed, it passed all traffic while reporting a successful load. A load with no network
  filters is now treated as failed: at startup the proxy runs without an engine and `/health`
  reports `503`, and on a refresh it keeps the previous rule set and logs a warning. A refresh
  that lacks any list the rule set in use came from is refused the same way, so one list's
  outage no longer drops it from filtering until the next refresh.
- **`crawl_site` `same_domain_only` was ignored by the Firecrawl, map and sitemap
  strategies.** Only BFS received it. `true` now drops URLs off the start URL's hostname on
  every strategy, and the result notes how many were dropped. `false` follows off-site links
  only through BFS (`CRAWL_BFS_ENABLED`), where every page fetch is SSRF-guarded like
  `fetch_url`. Without BFS the crawl stays on the site and the result says so. Firecrawl is never
  asked to follow external links.
- **Failure reasons shown by `domain_stats`** (every fetch tier's and the Firecrawl crawl
  phase's last failure) are bounded to 200 characters and kept to one line. They carry upstream
  error text. Relayed upstream error text in fetch failure reasons and crawl log lines is
  bounded the same way, and adblock-proxy caps each filter list at 16 MiB and bounds its error
  log lines.
- **Error text relayed from upstream could include credentials from a configured service URL.**
  Node's `fetch()` rejects a URL with `user:password@` and puts the whole URL in its error
  message, which reached log lines, `domain_stats` and the NATS `fetch.tier.miss` event. URL
  userinfo is now scrubbed from that text before it is bounded, and every string in every NATS
  event is scrubbed before it is published. Passwords that hold an unencoded `@`, `/` or `://`
  are now scrubbed whole, up to the last `@` before the next whitespace. An `@` after a `?` or
  `#` that follows the host or an earlier `@` may be a query or fragment value, so that whole
  URL is redacted. The rule has limits. When the text before the first unencoded `/` reads as
  `host[:port]` (`user:1234/rest@host`, `user:/rest@host`, a username or token holding a `/`),
  it is taken as a host and the rest as a path, so nothing is scrubbed. Node parses those URLs
  the same way: as a host with no credentials, so its error names only the host. A password
  holding a space is cut at the space and not scrubbed. Percent-encode `@`, `/`, `:` and spaces
  in credentials (`%40`, `%2F`, `%3A`, `%20`). The redaction pattern now caps the scheme it
  scans for, so long crafted text can no longer make it take seconds.
- **`crawl_site` cached an empty manifest when `same_domain_only` dropped every Firecrawl
  page** (a `www.` crawl for a bare domain, say), and skipped the map, sitemap and BFS
  strategies. It now falls back to them.
- **A crawl manifest cached by an earlier version was served without the new
  `same_domain_only` filter** until it expired. Manifest cache keys are versioned, so older
  entries are no longer read.
- **The `search.expand` span attribute read `false` when expansion ran by default**
  (`EXPAND_QUERIES=true` with `expand` omitted). It now records the value the search used.
- Crawl log lines put the crawl URL on one line.

### Changed

- The `same_domain_only` description in `crawl_site`'s schema says what the flag does. This
  is the only change to the published tool list.
- Tool spans carry the parsed argument values: `crawl.same_domain_only` on `tool.crawl_site`
  and `search.expand` on the three search tools.
- CI parses every compose file in `examples/` in an empty environment and checks that the
  local paths they name exist.
- Every `actions/checkout` in the CI, image-publish and secret-scan workflows sets
  `persist-credentials: false`.
- The vendored EasyList and EasyPrivacy lists for playwright-adblock are refreshed.
- Comments, docs, earlier CHANGELOG entries and the CodeRabbit config no longer name a
  particular deployment.
- The image-publish smoke test pins `curlimages/curl` by digest.
- `docs/architecture.md` says which signals a cache failure produces (stderr and an OTel
  counter, no NATS event).

## [3.31.1] - 2026-11-17

Fixes a 3.31.0 regression in boolean arguments, narrows where `GITHUB_TOKEN` is sent, and
hardens the release workflow.

### Fixed

- **Boolean arguments read the string `"false"` as `true` in 3.31.0.** The #79 fix parsed
  `expand` (on `search`, `search_and_fetch` and `search_and_summarize`) and `crawl_site`'s
  `same_domain_only` with `z.coerce.boolean()`, which is `Boolean(input)`: every non-empty
  string was `true`. `same_domain_only: "false"` quietly kept the crawl on one domain, and
  `expand: "false"` turned query expansion on (about 3 s and an LLM call). These arguments now
  accept `true`/`false` and the strings `"true"`/`"false"` (any case), still treat `""` and
  `null` as omitted, and reject anything else (`"0"`, `"1"`, `"yes"`, numbers). The published
  tool schemas are unchanged.
- **A `tree` URL that names a file** (GitHub redirects such a page to the blob) failed with a
  `TypeError` from the directory listing. It is now fetched as its `blob` URL would be.

### Changed

- **`GITHUB_TOKEN` is sent only with URLs shaped like the GitHub fast path's repository
  endpoints:** README, contents, releases, the ref lookup for `tree` URLs, and
  `raw.githubusercontent.com` files.
  - **Behaviour change:** any other `api.github.com` URL a caller passes to `fetch_url` is now
    fetched without the token. Public data still comes back; private data at those URLs gets
    GitHub's 401 or 404.
  - **The match is by URL shape, not by who built the URL.** A URL of one of those shapes
    passed to `fetch_url` gets the token for any repository the token can read: private-repo
    files, and on `releases`, draft releases of repositories the token can push to. For agent
    use, give the server a fine-grained token limited to public repositories, or read-only on
    selected repositories.
  - A `raw.githubusercontent.com` URL whose ref writes a slash as `%2F` (`feat%2Fx`) is not
    matched and goes without the token. Write the slash literally (`feat/x`).

### Security

- github.com path segments are validated before they go into an API request. Owner and
  repository must be plain GitHub names (`A-Z a-z 0-9 _ . -`), and a release tag, directory or
  file segment that decodes to a path separator (`/` or `\`) is refused. Each segment is encoded
  on its own. So a file or directory whose name contains a backslash, and a release-tag URL that
  writes a slash as `%2F`, are refused by the fast path; the same tag URL with a literal `/` is
  not.
- Release workflow: the `actions/setup-node` steps set `package-manager-cache: false`, so no
  dependency cache can feed the job that builds the published tarball or the one that holds
  `id-token: write`. The `actions/checkout` steps in the release and CodeQL workflows set
  `persist-credentials: false`. `npm publish` names `./*.tgz`.
- Dependabot groups the `@opentelemetry/*` packages (version and security updates), so
  packages that pin each other arrive in one PR.

## [3.31.0] - 2026-11-16

Two contributed fixes from @blakemartz (#89, #90), empty optional arguments accepted as omitted
(#79), zod 4, and the dependency advisories that had the audit job failing on `main`.

### Changed

- **`crawl_site` now stays under the start URL's path** (#90, contributed by @blakemartz). The
  sitemap, `/map` and BFS strategies ignored the path:
  `crawl_site("https://valkey.io/docs", max_pages: 5)` returned the home page
  and four author pages — the first five entries of the site-wide sitemap — and no docs, and
  BFS followed navigation links out of the section. A start URL with a path now confines every
  strategy to that path and below, on a segment boundary (`/docs` matches `/docs/install`, not
  `/docs-old` or `/blog/docs`), which is what Firecrawl's crawl, phase 1, already did. The
  manifest note says when the scope applied.
  - **Behaviour change:** a crawl that started at a subpath and relied on getting the whole
    site now gets only that section. Pass `include_path: "/"` for the old result; any explicit
    `include_path` replaces the default scope. A start URL at the site root is unaffected.
  - An empty scope returns an error manifest whose note names the scope and the opt-out,
    instead of pages from elsewhere on the site.
  - Manifests are cached under a key that includes the default scope, so a site-wide manifest
    an earlier version cached for the same start URL is not served as the scoped result.
  - A start path ending in `/` keeps its last segment even when it contains a dot, so
    `https://example.com/v1.2/` is scoped to `/v1.2`. A dotted last segment without a trailing
    slash (`/docs/index.html`) is still read as a file name, except when it is the only
    segment: `https://example.com/v1.2` is scoped to `/v1.2` rather than the whole site, and
    only an index page (`/index.html`) at the root still means the whole site.
  - An explicit `include_path` now reaches past the start path in the Firecrawl phase too:
    under `FIRECRAWL_API_VERSION=v2` the crawl request sends `crawlEntireDomain`. Before this,
    Firecrawl stayed under the start URL's path, so `include_path: "/"` from a subpath returned
    only that section. The option is not verified for v1, so under v1 `crawl_site` never sends it
    and skips the Firecrawl phase when `include_path` is given.
- **`docs/tools.md` listed a `bfs` parameter on `crawl_site` that the tool has never taken**;
  BFS is the server-side `CRAWL_BFS_ENABLED` switch. The row now lists the real parameters (#90).
- **zod 3.25.76 → 4.6.7.** zod 3 has no fix for GHSA-mrhx-c7xc-m3w5. Tool behaviour is unchanged.
  The published `tools/list` schemas change in two ways; every enum value, default, bound and
  description is the same:
  - input schemas no longer carry `additionalProperties: false`. The server still drops unknown
    argument keys, as before, so only what a client is told to reject before sending changes;
  - `domain_stats`' output schema repeats the tier-stats object inline where it used `$ref`s.
    The two are equivalent.
- **Dev and CI:** @biomejs/biome 2.6.2, vitest and @vitest/coverage-v8 4.1.12, vite 8.3.5 (#93);
  codeql-action 4.39.0, upload-artifact 7.0.2, download-artifact 8.0.2, scorecard-action 2.5.0
  (#92). OpenTelemetry sdk-node and the OTLP HTTP exporters 0.222 → 0.223, together (#83, #84,
  #85).

### Fixed

- **`fetch_url` answered most github.com pages with the repo's README** (#89, contributed by
  @blakemartz). The GitHub fast path
  claimed every `github.com` URL but only knew two shapes, `blob` files and the repo root, so
  `…/releases`, `…/releases/tag/<tag>`, `…/issues/<n>`, `…/pull/<n>`, `…/commit/<sha>`, wiki and
  owner pages all came back as the root README — titled as the README, but returned for the
  requested URL with no error. An agent asked for Valkey's latest release fetched
  `github.com/valkey-io/valkey/releases`, got the README, and had to work out on its own that
  the fetcher was wrong. A `tree` URL for a subdirectory got the root README too.
  - Release pages (`/releases`, `/releases/latest`, `/releases/tag/<tag>`) now come from the
    releases API as markdown: tag, name, date, pre-release flag, notes. The rendered page puts
    roughly 100 lines of site navigation ahead of the notes, and GitHub's `robots.txt` points
    crawlers at the API.
  - `tree` URLs return that directory's README at that ref, or its file listing when it has
    none (`robots.txt` disallows `/*/tree/`, so the cascade is no fallback there).
  - Every other `github.com` page now takes the normal fetch cascade and is rendered as the page
    it is.
  - Results cached by earlier versions keep serving the README for up to the fetch TTL
    (24 h by default); `clear_cache` with `target: "fetch"` drops them.
  - A `tree` URL's ref is sent to the API as one query value, so a ref containing `&` or `=`
    cannot add parameters to the request.
  - A `tree` URL whose ref contains a slash (`…/tree/feature/topic/docs`) is resolved
    against the repo's branches and tags (the longest match wins) instead of taking `feature`
    as the ref. If that lookup fails (a rate limit, say), the fetch fails rather than guessing a
    ref and serving another directory; the lookup error is recorded as the GitHub tier's
    failure reason.
  - A release URL with a query (`…/releases?page=2`) takes the normal fetch cascade. The API
    call ignores the query, so page 2 was answered with page 1. A repo-root URL with a query
    does too: `?tab=security-ov-file` shows the security policy, which the README call never
    fetched.
- **The `search_and_fetch` and `fetch_url` descriptions said every GitHub URL is fetched via
  the GitHub API.** They now name the repo, file, directory and release shapes that are.
- **An empty or null optional argument failed the whole call** (#79). Some models send every
  field of a tool's schema and fill the ones they mean to omit with `""` or `null`. `time_range:
  ""` was not one of the enum values, and `num_results: ""` coerced to 0, below the minimum of 1,
  so the call was rejected with `-32602` and every search from such a model failed. On all seven
  tools, `""` and `null` in an optional argument now mean the argument was not given, and its
  default applies. Required arguments (`query`, `url`) are unchanged, and a non-empty invalid
  value is still an error. The published input schemas are unchanged.
  - `crawl_site` with `include_path: ""` gets the default scope described under Changed, as if
    `include_path` were omitted, rather than switching the scope off.

### Security

`pnpm audit --prod` reported 28 findings on 3.30.1 (8 high) and reports none now.

- **@modelcontextprotocol/sdk 1.31.0 → 1.32.1** (#82): GHSA-22jm-h49p-29qw and
  GHSA-46jr-4wx8-v453 (high), plus two moderate. The range floor moves to `^1.32.1`.
- **zod 4.6.7:** GHSA-mrhx-c7xc-m3w5 (high). See Changed.
- **undici 7.30.0 → 7.30.2**, range `^7.30.1`: four high and four moderate advisories.
- **fast-xml-parser 5.11.2 → 5.12.1**, range `^5.12.0`: one low.
- **`pnpm.overrides`**, all reached through the SDK; each keeps its upper bound: body-parser
  `>=2.4.0` (new, high), hono `>=4.13.16`, @hono/node-server `>=2.1.6`, fast-uri `>=4.2.3`,
  ip-address `>=10.7.4`, qs `>=6.16.1`.

## [3.30.1] - 2026-10-06

Dependency release. No application code changed.

### Changed
- **undici 7.29.1 → 7.30.0** (#73) and **fast-xml-parser 5.11.1 → 5.11.2** (#74), both lock
  refreshes within existing ranges.
- **Dev only:** @biomejs/biome 2.5.15, @types/node 22.20.5, fast-check 4.10.2, vite 8.3.2
  (#76). **CI:** codeql-action 4.38.0 → 4.38.2, all three subpaths on one SHA (#69).

### Security
- **@modelcontextprotocol/sdk 1.30.0 → 1.31.0** (Dependabot #75, folded in). Its resolution
  also moves proxy-addr 2.0.7 → 2.0.8 (critical) and ip-address 10.1.0 → 10.7.3 through
  express and express-rate-limit. proxy-addr was not reachable here: nothing in `src/`
  imports express, and a startup trace of the HTTP transport never resolved express or
  proxy-addr. It shipped in the image and failed the audit gate, so it is fixed anyway.
- **Lock refresh within existing ranges:** @grpc/grpc-js 1.14.4 → 1.14.5, source-map-js
  → 1.2.2, fast-uri 4.1.4 → 4.2.1. `pnpm audit --prod` and `--dev` report nothing.
- **`pnpm.overrides` floors raised** to the current fixes: fast-uri `>=4.1.5`, ip-address
  `>=10.7.1` (vikunja#1031).

## [3.30.0] - 2026-09-20

### Fixed

- **The `llms.txt` fast path could not hit, for any page on any Anthropic domain
  (vikunja#640).** `llms-full.txt` moved to YAML front-matter, which writes the per-page key
  lowercase; `URL_LINE_GLOBAL` was `/^URL:/`, case-sensitive. Measured against the live
  document on 2026-09-20: `^URL:` matches **0** times, `^url:` matches **629** — exactly the
  page count the file's own header advertises. The fallback extractor matched 0 as well,
  because the document carries no `## [title](url)` construct at all. `extractSection`
  therefore returned null for every possible input, after downloading 35 MB to do it.

  The ticket and the build plan both put the cause at host mismatch — `docs.anthropic.com` is
  allowlisted while content URLs point at `platform.claude.com`. That conclusion was right and
  the mechanism was not, which matters because the fix that follows from it does not work:
  running the real `extractSection` over the real document misses on `platform.claude.com`
  URLs too. Adding that host to the allowlist would have changed nothing except which origin
  downloads 35 MB before failing. `pathsMatch` already handled the cross-host prefix by suffix
  match, so that half was never broken.

  `domains.json` **replaces** `docs.anthropic.com` with `platform.claude.com` rather than
  adding it: the old host now 302s to the new one and serves an identical document, and the L1
  body cache is keyed by origin with a 64 MB total — two 35 MB bodies would thrash a cache
  that comfortably holds one. Re-measured while here: **35.2 MB decoded, 3.85 MB on the wire**,
  against the 40.3 MB the `MAX_SIZE_BYTES` comment recorded.

- **The Hister fast path had never once run, and could not have (vikunja#643).** `hister.ts`
  parsed the plain-text block Hister emitted before it moved to a prose security preamble
  followed by JSON. The first thing it tested was `startsWith("Found")`, so on the current
  format it returned null at the first step.

  What was actually broken was the silence: a null was indistinguishable from "not in the
  index", from "unconfigured", and from "cannot read the answer", and nothing recorded which.
  Every miss now carries a reason on the OTel counter — `not-configured`, `not-indexed`,
  `url-mismatch`, `empty-text`, `no-content`, `unparseable`, `schema-mismatch`, `rpc-error`,
  `http-error`, `transport` — and the subset meaning "the integration is broken" rather than
  "the page is not indexed" also writes one throttled stderr line. `schema_version` is gated,
  so the next format change fails loudly instead of degrading to the same silence.

  The exact-URL equality check is kept; only the field it reads moved, to
  `untrusted_content[0].fields.url`. Only `title`, `url` and `text` are ever returned — the
  `SECURITY NOTICE` preamble and `security.instruction` are Hister addressing the agent, not
  page content, and letting either into a returned body would put imperative text inside
  something a model reads as a fetched document.

- **`hister` reported ON in the startup capability line with only `HISTER_URL` set**, while
  every lookup 403'd. Now derived from URL **and** token, using the same predicate the fetch
  path gates on, so the line and the behaviour cannot disagree.

- **Two telemetry spans counted call-site traversals rather than work done.**
  `withSpan("hister", …)` and `withSpan("llms_full_txt", …)` wrapped their calls while the
  guard lived inside the callee, so SigNoz showed ~60 spans each over 15 days against ~105
  total fetches — a pair of paths apparently in constant use, one of them entirely inert on a
  container with no `HISTER_*` set at all. **Zero Hister lookups have ever happened; do not
  read that span count as a baseline.** Both now open their span behind a call-site guard,
  matching `github`, `kiwix`, `youtube` and `reddit`, which were always correct — those two
  were the only fast paths without such a guard, and the only two that were wrong.

### Added

- **A CI gate asserting every action resolves to one SHA across all workflows.** Commit
  `76c9969` added a workflow and a `ci.yml` job with action SHAs hand-copied from an older
  revision, reverting three pins Dependabot had already bumped *after* those PRs merged. Per
  file every pin looked correct; the defect existed only in the relationship between files.
  `github/codeql-action/{init,analyze,upload-sarif}` are normalised into one family, because
  CodeQL aborts a run whose init and analyze come from different versions. The checker carries
  nine self-test fixtures — five that must go red, four that must stay green — run in CI before
  the real check on every run.

- **Secret scanning as an actual gate.** `.gitleaks.toml` had sat at the repo root for months
  with nothing running it, so the repo looked covered and was not. `secret-scan.yml` runs a
  pinned gitleaks release (verified by a digest recorded in-repo, not fetched alongside the
  binary) on every push and PR, plus a scheduled full-history scan at `fetch-depth: 0` — a
  credential in public history survives deletion of the commit that introduced it, so that one
  is detection, not prevention.

  Its self-test asserts **this repo's own rules**, not merely that a scanner ran: if `--config`
  cannot be read gitleaks silently falls back to its bundled ruleset, and every homelab rule
  stops running while the scan still passes green. Three traps were measured while building it
  — `if gitleaks …; then` reads exit 127 as a detection; gitleaks exits 1 both for "leaks
  found" and "bad config"; and a randomly generated fake token fires on only 13 of 40 trials
  because the high-cardinality rules score entropy.

- `.pre-commit-config.yaml`, deliberately a subset of CI and never a superset. The biome hook
  is local and resolves from the lockfile rather than pinning a version, after a pinned one
  went stale within the hour.

### Changed

- All `github-actions` bumps now arrive as one PR (`.github/dependabot.yml`), in **two** group
  entries — a rule without `applies-to` covers version updates only, and Dependabot never
  groups security updates with version ones, so one entry would leave the identical shatter on
  the security channel.
- The seven `pnpm.overrides` floors are bounded below their next major. `fast-uri` was written
  `>=4.1.3` with no ceiling, despite a major-boundary CVE being the stated reason
  `dependabot.yml` ignores majors at all. A no-op for today's tree by design — every package
  already resolves inside its current major.
- repo-conform: 28 pass / 4 fail → **32 pass / 0 fail** at tier `supported`.
- `AGENTS.md`'s SSRF exempt list named five internal services and omitted three that use bare
  `fetch` on identical grounds (Kiwix, Hister, the solver). Restated as a rule rather than a
  list that falls stale.

### Security

- Relayed upstream text is bounded before reaching a log line or a caller.
  `boundRelayedText()` moved from a private one-call-site helper in `fetch.ts` into
  `fetch-utils.ts` and is now shared — a pattern with one call site and no shared home is one
  the next module skips, which is exactly what happened.
- The HTTP status is recorded on the Hister miss counter, so a 403 from a wrong bearer token
  and a 502 from a service that is down are no longer the same point on the metric.

## [3.29.0] - 2026-09-07

### Changed

- **The `playwright-adblock` image no longer downloads its filter lists at build time
  (vikunja#716).** EasyList and EasyPrivacy are vendored under
  `docker/playwright-adblock/lists/` with a `SHA256SUMS` file the Dockerfile asserts via
  `sha256sum -c`. Two builds of the same commit now produce the same image.

  This was not a theoretical reproducibility concern. **The v3.28.0 release failed on exactly
  this step and needed a re-run** — `easylist.to` was reachable from a production host at the time, so the
  failure was specific to the runner's egress and not something to design around. The re-run
  is the part that mattered: this image sits in front of Firecrawl v2's renderer, its
  `verify-ssrf-guard.sh` step is a real security control, and a build that fails for unrelated
  network reasons teaches whoever is releasing to re-run until green.

  `sha256sum -c` replaces `fetch-lists.mjs`'s `MIN_BYTES` floor and is strictly stronger: it
  fails on a corrupted or substituted list, not only an implausibly small one. `SHA256SUMS`
  deliberately carries no `.txt` extension, because `init-adblock.js` parses every `*.txt` in
  that directory as filter rules.

  **The acceptance test is `--add-host easylist.to:127.0.0.1`, not `--network none`, and that
  is deliberate.** `npm ci` in this Dockerfile genuinely needs the npm registry, so an offline
  build fails for a reason unrelated to the property under test — red whether or not the
  vendoring worked. Blackholing one host fails if anything reaches `easylist.to` and passes
  only because nothing does. Verified two-sided before it shipped: the pre-vendoring
  Dockerfile **fails** that build, this one passes. Both assertions run in CI as a new
  `playwright-adblock` job, the second checking that the baked lists parse into an engine that
  blocks two known rules and allows two known non-rules — a file can pass a checksum and still
  be rules nobody can parse.

  `fetch-lists.mjs` survives as a maintenance script and is excluded from the build context by
  a new `.dockerignore`, so a future `COPY` cannot quietly restore the coupling.
  `.github/workflows/adblock-lists-refresh.yml` re-fetches weekly and opens a PR; note that PR
  carries **no CI checks**, because GitHub does not trigger workflows for a PR opened with
  `GITHUB_TOKEN` — the workflow therefore runs the build and engine assertions itself before
  opening it.

  Cost, measured: 2.07 MB + 1.50 MB = **3.41 MB** vendored, ~1.1 MB per refresh in git history
  once compressed. Expect header-only churn in those diffs even when no rule changed —
  upstream regenerates `! Version` / `! Last modified` / `! Commit` roughly every ten minutes.

  `docker/adblock-proxy` is untouched and still fetches at **runtime** from a defaulted
  `ADBLOCK_FILTERS_URL` — non-reproducible in the opposite direction. Deliberate for now, since
  only the playwright image fronts an SSRF guard; tracked as vikunja#718.

- Dependency bumps: `@opentelemetry/{sdk-node,exporter-metrics-otlp-http,exporter-trace-otlp-http}`
  0.220.0 → 0.222.0, `@opentelemetry/sdk-metrics` 2.9.0 → 2.11.0, `iovalkey` 0.3.3 → 0.4.0,
  `@biomejs/biome` 2.5.3 → 2.5.12, `vitest` + `@vitest/coverage-v8` 4.1.10 → 4.1.11,
  `actions/setup-node` 6.3.0 → 6.5.0, `actions/checkout` 6.0.2 → 6.1.0.

  `exporter-trace-otlp-http` had no Dependabot PR: `open-pull-requests-limit: 5` was already
  saturated, so it was never opened. Since `^0.220.0` on a 0.x version pins the minor, taking
  the other three OTel bumps without it would have left one SDK component two minors behind
  its siblings — a skew produced by a queue limit rather than a decision.

  `iovalkey` 0.4.0 is a 0.x minor on a runtime dependency whose cache fails **soft**, so a
  regression would look like nothing being wrong and CI has no cache backend to catch it. It
  was exercised against a real Valkey 8.1.9 with 0.3.3 as a control: identical on nine
  functional checks — including `cacheAtomicUpdate`'s custom Lua `casSet` path on both
  branches and 20 concurrent increments — and on five failure-path checks.

### Security

- **Transport-failure descriptions are redacted at the sink, not at one call site
  (vikunja#715).** `describeTransportFailure` interpolates the raw `err.message`, and both
  Node's `fetch` and ioredis put a credentialed URL in that message — for a cache backend,
  that means an inline password.

  The ticket reads as one line in `src/tools.ts`. It is not: the function has **five** call
  sites and exactly one of them redacted. `src/domain-stats.ts`, `src/domain-snapshot.ts`,
  `src/robots.ts` and `src/tiers/crawl4ai.ts` were all returning it verbatim. Fixing the named
  call site would have closed one and left three — the same "guarded one path, missed the
  others" pattern `src/log.ts` already documents. The redaction now lives in
  `describeTransportFailure` itself and covers all five plus `warnDependencyFailure`'s stderr
  line. `src/resources.ts` keeps its own call as defence in depth; the function is idempotent.

- **`redactUrlCredentialsInText` now redacts bare-token userinfo, not only the colon form.**
  It required a `:` inside the userinfo segment, so `scheme://TOKEN@host` passed through
  unredacted — which is exactly how a bearer token or a GitHub PAT appears in a URL. No
  credential this repo reads takes that shape today, but this is the release that took the
  redaction sink from one call site to five, so a shape the shared regex misses now leaks on
  all of them at once. Excluding `/` is what keeps the widening safe: an `@` in a path, query
  or fragment cannot be reached, and there are now five negative controls asserting exactly
  that.

  Found by the `searxng-mcp-release-hygiene-2026-09` security audit (its only Low finding;
  0 Critical/High/Medium).

## [3.28.0] - 2026-09-07

### Added

- **A four-rung compose ladder in `examples/` (vikunja#710).** `compose.minimal.yml`,
  `compose.crawl4ai.yml`, `compose.reranker.yml` and `compose.full.yml`, each a strict superset
  of the one above it (asserted in `tests/compose-namespace.test.ts`). The graceful degradation
  the README describes was previously only visible by reading `src/config.ts`; each rung now
  states in its header what works, what does not, what it costs in containers and RAM, and which
  environment variable moves you up.

  Every capability line quoted in a header was **measured against the built artefact on
  2026-09-07**, not predicted. That mattered: rungs 2 and 3 originally printed an identical line,
  because `reranker` reported `unverified` whether or not one was deployed.

  `docker-compose.example.yml` and `docker-compose.full.yml` are **removed**. Nothing on the
  ladder was ported forward from them — both predated #690, #694 and #697, and each service block
  was re-derived against current reality.

### Added

- **Two MCP Resources (vikunja#707)** — `config://searxng-mcp` and `stats://domains`. Additive:
  all seven tools are unchanged, and `resources/list` was verified live alongside a `tools/list`
  still returning 7.

  `config://searxng-mcp` is built from an **allowlist**, deliberately. Assembling it by dumping
  config and stripping known secrets would leak the next credential someone adds, and there are
  already seven in `config.ts`. Secrets are reported as a boolean — configured or not — and every
  emitted URL goes through `redactUrlCredentials`, since Basic Auth in `SEARXNG_URL` and an inline
  password in `CACHE_URL` are both supported. `credentials_configured` reads the environment
  directly rather than the config exports, so `FIRECRAWL_API_KEY`'s `placeholder-local` default
  cannot report a credential the operator never set.

  Verified on the live wire, not just in unit tests: a server started with credentialed
  `SEARXNG_URL`/`CACHE_URL` and four sentinel secrets returned a payload containing **none** of
  them. The guarantee is mutation-tested — four deliberate leaks were introduced (disable URL
  redaction, emit the raw auth token, add a new field carrying an API key, aggregate despite an
  unavailable database) and all four were caught. The "new field" case is why the test scans the
  whole serialised payload for each sentinel rather than checking named fields.

  `stats://domains` mirrors the aggregate projection of the `domain_stats` tool, including its
  `unavailable` branch: a database that could not be read reports `available: false` with the
  reason, never a count. Confirmed live — with no cache backend it returns
  `"domain database not configured (no cache backend)"` rather than zero domains (vikunja#688).

  **Post-audit remediation.** The security audit (1 Low, no Critical/High/Medium) found
  `LLM_API_KEY` missing from `credentials_configured` — a real bearer token sent as
  `Authorization: Bearer` in `src/ollama.ts`. No value leaked, since every field there is a
  boolean, but a transparency resource that under-reports a configured credential fails at
  the one job it has.

  Sweeping every credential-shaped env var in `src/` rather than fixing the single instance
  found two more: `NATS_PASSWORD` and `NATS_CREDS`, both read straight from `process.env` in
  `events.ts` rather than exported from `config.ts` — so any check that enumerated
  `config.ts` alone would still have missed them. `VALKEY_URL`/`REDIS_URL` were confirmed
  NOT gaps: they resolve into `CACHE_URL` and are already redacted at `endpoints.cache`.

  The list is now a single exported `CREDENTIAL_ENV`, and `tests/resources.test.ts` walks the
  source tree and fails when a credential-shaped env var is absent from it — so the next
  credential added breaks CI instead of silently going unreported. An allowlist cannot leak
  but it can under-report, and no assertion about the fields that DO exist can detect one
  that does not. Mutation-tested three ways: removing `LLM_API_KEY` (the audit's finding),
  removing `NATS_PASSWORD` (the sweep's), and introducing an undeclared
  `NEW_SERVICE_API_KEY` — all three fail with a message naming the variable and the fix.

  **Not reachable through scoped-mcp.** Established before building, per the plan. scoped_mcp
  1.14.0's `mcp_proxy.py` touches exactly `client.list_tools()` and `client.call_tool()` — a tool
  re-registration model, not a JSON-RPC passthrough — and `grep -rln "list_resources\|read_resource"`
  over its tree returns zero files. So these ship value to Claude Desktop and LibreChat but not to
  agents behind that proxy. Recorded in `src/resources.ts` and the README rather than left for the
  next reader to rediscover.

- **Property-based testing with `fast-check`, and the coverage gate raised to 90 lines /
  85 branches (vikunja#706)** — matching the gate `ihor-sokoliuk/mcp-searxng` runs.

  Measured 2026-09-07: **statements 90.47%, branches 85.09%, functions 88.93%, lines 92.53%**,
  up from 85.72 / 79.14 / 84.73 / 88.00. Test count 1024 → 1157.

  `tests/ssrf-guard.fuzz.test.ts` generates across every reserved IPv4/IPv6 range rather than at
  hand-picked addresses, and asserts representation equivalence — the same address written two
  legal ways must classify identically, which is where SSRF guards actually fail. Mutation-tested:
  4 of 5 deliberately-broken guards were caught. The survivor (a `::`-expansion off-by-one) is
  recorded in the test file as **unreachable** rather than papered over — `isIP()` rejects those
  inputs before `ipv6ToBytes` ever runs, verified directly.

  `tests/extractors.fuzz.test.ts` runs the extractor layer over malformed, truncated and hostile
  HTML. Its generator was instrumented rather than trusted: the first version produced JSON-LD on
  132 of 400 runs but `source === "json_ld"` on **zero**, so the implication test at the bottom of
  the file was passing with an antecedent that never held. Widening the generator to emit bodies
  above the 300-char threshold took that to 78 of 400 — and immediately failed, exposing that the
  assertion itself named a field (`body`) that does not exist on `JsonLdArticle`.

  Hand-written branch tests then covered what properties could not reach: the compare-and-set
  write path and SCAN pagination in `cache.ts`, the CLI exit codes (a maintenance run that wrote
  nothing must not exit 0), `withSpan`'s credential redaction, the NATS publish hooks, the
  profile/tier-skip config paths in `domains.ts`, and the version-varying SearXNG meta shapes.

  Coverage is stable run-to-run despite the random seeds — four consecutive full runs at exactly
  1661/1952 branches. Checked, because random input would otherwise be a real source of a flaky
  gate. The gate itself was proven by raising the branch floor to 86 and confirming a non-zero
  exit, then restoring it.

### Security

- **CodeQL and OSSF Scorecard workflows added (vikunja#705)**, both SHA-pinned. CodeQL scans
  `javascript-typescript` **and** `actions` — the repo has five workflows holding a GHCR token, an
  npm publish token and `packages: write`, and adding CI surface without scanning CI surface is
  how an injection into a `run:` block goes unnoticed.

- **Top-level `permissions: contents: read` added to `ci.yml`, `release.yml` and
  `docker-publish.yml`.** Scorecard's Token-Permissions check scored the repo **0/10** naming all
  three (measured 2026-09-07, scorecard v5.3.0): with no top-level block, every job without its
  own `permissions:` ran with the repository default, which is broader than any of them needs.
  Affected jobs are `ci.yml`'s three and `release.yml`'s `build` — all of which only check out,
  build, test and upload an artifact. Jobs that already declared their own permissions are
  unchanged, since a job-level block replaces the top-level one outright rather than merging.

- **`docker/reranker/Dockerfile` base image pinned by digest** —
  `python:3.12-slim@sha256:78387bc…e184ea`, the repo's one unpinned container image per
  Scorecard's Pinned-Dependencies check (9/10). Digest verified independently with
  `docker buildx imagetools inspect`, and the image rebuilt to confirm. The pip versions in that
  file were already pinned; `--require-hashes` was not adopted, because a fully hash-pinned
  requirements set including transitive dependencies is disproportionate here and would rot
  faster than it protects.

### Fixed

- **`CACHE_URL=""` and `RERANKER_URL=""` now actually disable the call, instead of only changing
  the startup capability line.** Both variables have non-empty defaults (`redis://localhost:6381`
  and `http://localhost:8787`) and no kill switch, so an empty string is the only way to turn
  either off — which is what a minimal deployment must do. It set the line to `cache=off` and
  `reranker=off` while the process kept calling: `new Valkey("")` fell through to ioredis's own
  default of `127.0.0.1:6379`, an address that appears in no configuration anywhere, and the
  reranker issued `fetch("/v1/rerank")` — a relative URL that throws on every search.

  Both failed soft, so results stayed correct and nothing looked broken. Found by running
  `examples/compose.minimal.yml`, which sets both to empty precisely to get a clean run, and
  reading the container log:

  ```
  cache client error — serving live until it recovers: connect ECONNREFUSED 127.0.0.1:6379
  reranker unavailable — using SearXNG result order: Failed to parse URL from /v1/rerank
  ```

  Same class as #695: a status field describing intent rather than observation. The new tests in
  `tests/disable-switches.test.ts` assert the ABSENCE of a call, so each carries a positive
  control proving the call still happens when the URL is set.

- **`FIRECRAWL_API_VERSION` documentation corrected.** The README and the retired
  `docker-compose.full.yml` both stated the default was `v2`. `src/config.ts` returns `v1`, and
  has since the version axis was introduced — `docs/configuration.md` had it right. This matters
  beyond a typo: the playwright adblock sidecar only applies on `v2`, so a stack that wired it
  and relied on the documented default got no tier-1 adblocking at all, silently.
  `examples/compose.full.yml` now sets `FIRECRAWL_API_VERSION: v2` explicitly and says why.

- **`tests/compose-namespace.test.ts` scans `compose*.yml`, not just `docker-compose*.yml`.**
  The guard that prevents a repeat of the 4.5h production reranker removal (#694) matched only
  the legacy filename, so the four new ladder files were outside the set it checks. It went red
  on the file count when the two old files were deleted; bumping the count alone would have
  restored green while leaving every new file unguarded.

### Changed

- **`CONTRIBUTING.md` rewritten for what it omitted (vikunja#711).** Its age was not the
  defect — Node 20+, pnpm 10.30.3+, and the build/test/lint commands were all still correct.
  What was missing: the coverage floor a contributor must not drop below and the provenance
  convention attached to it, that `pnpm test` runs `--typecheck` so type errors fail the suite,
  that `CHANGELOG.md` is expected to be updated per PR, and any answer at all to "what should I
  work on".

  On that last point it now says plainly that planning is tracked outside GitHub and directs
  proposals and questions to **GitHub Discussions** (newly enabled), with bug reports staying in
  Issues. An unexplained empty Issues tab reads as abandonment; an explained one does not.

  It also drops a broken instruction: `docker run -d -p 8081:8080 searxng/searxng` was offered as
  the quick local setup, and a stock SearXNG serves HTML only. Every searxng-mcp call requests
  `format=json` and gets a 403, which looks like an auth failure rather than a missing output
  format. It now points at the compose ladder, whose `examples/searxng/settings.yml` enables it.

  The commit-convention section no longer claims uniform history. Measured: of the last 100
  non-merge, non-squash commits 95 conform, and the 5 that do not are all pre-v3.4 — while
  squash-merge commits on `main` carry the PR title by construction.

- **Community health files added (vikunja#709)** — `CODE_OF_CONDUCT.md` (Contributor Covenant
  2.1), `.github/PULL_REQUEST_TEMPLATE.md`, `.github/CODEOWNERS` and `.github/dependabot.yml`
  (npm + github-actions, weekly, dev deps grouped, semver-major ignored). Repo settings: GitHub
  Discussions enabled, Wiki and Projects disabled (both were on and empty), homepage set to the
  npm package page.

  The community-profile API's `issue_template: MISSING` is a **false positive** for
  directory-based templates and was deliberately not "fixed" — the same field reports MISSING for
  two repositories sitting at 100% health.

- **README Quick Start leads with the ladder**, as a four-row table, and quotes the capability
  line the minimal command actually prints. The previous text claimed "everything but `tier3` and
  `wayback` reports `off`" — measurement says `wayback` is `off` (it is a feature flag, default
  false) and `cache` and `reranker` report `unverified`, not `off`, unless explicitly emptied.

## [3.27.0] - 2026-09-06

### Fixed

- **`search_and_summarize` no longer degrades to raw pages in silence (vikunja#703).**
  When the LLM was unreachable, timed out, or returned nothing usable, the handler emitted
  the fetched pages with no marker, no flag, and no note — byte-identical in shape to a
  `search_and_fetch` result. The reason was logged to container stdout, which the caller
  cannot read. An agent had no way to tell a synthesis from a failure, and the tool reported
  success either way. Same family as #695, where the capabilities line reported `reranker=on`
  through a 4.5h outage.

  The fallback now leads with
  `--- summarization unavailable (<kind>: <detail>) — the text below is raw fetched pages, NOT a synthesis ---`,
  ahead of the results rather than buried under them. `summarizePages()` returns a
  discriminated `failure` alongside the empty summary, because an empty summary was reached
  by three materially different routes that the old sentinel flattened into one:
  `not-configured` (no backend env var set — never a failure), `timeout`, `llm-error`,
  `parse-error`, and `empty-response` (valid JSON, no summary in it — the model declined,
  nothing broke). The MCP tool description now states the invariant explicitly: no marker
  means a real synthesis.

- **`think: false` is sent where Ollama actually reads it — reasoning traces have never
  been suppressed on the Ollama branch (vikunja#703).** Both the `/api/chat` and
  `/api/generate` bodies nested `think` inside `options`. In Ollama's API `think` is a
  **top-level** request field; `options` is the model-parameter bag (temperature, num_ctx,
  num_predict, …) and unrecognised keys there are silently ignored. So the flag had never
  once taken effect, on either call.

  Measured live against the deployed model, same payload: `options.think` returned a
  `thinking` field in 20.0s; top-level `think` returned none in 0.3s.

  This shipped because the only thinking-disabled assertion in the suite covered the
  `LLM_BASE_URL` branch — the branch that worked — while the Ollama branch that production
  deployments actually run had none. The new regression tests assert the request body **exactly**, via
  `toEqual` on the full object: a `toMatchObject`-style subset comparison passes on the buggy
  body too, because it cannot see the stray `options` key that is the entire defect.

### Security

- **`JSON.parse`'s error text can echo model output — accepted at Low, and the code comment
  that said otherwise is corrected (audit LOW, 2026-09-06).** `sanitizeFailureDetail`'s
  rationale claimed V8's JSON `SyntaxError` reports positions rather than echoing the unparsed
  content. That is true of the `Expected ','` family and false of the `Unexpected token`
  family, which quotes a ~10-30 char snippet verbatim — the claim was generalised from a
  single tested shape. The bound (whitespace-collapse, 200-char cap) already covered it, so no
  behaviour changes; the comment now states which family does what, and says the bound must
  not be removed on the grounds that the sources look benign.

  This is the third structurally identical OE-02 relay in this repo, after `src/fetch.ts`
  (Firecrawl's `data.error`) and `src/tiers/crawl4ai.ts` (Crawl4AI's `detail`/`error`). All
  three are now recorded as accepted at Low in the project's security record — the first two
  had been recommended by their own audits but never written down.

### Added

- **`OLLAMA_SUMMARIZE_TIMEOUT_MS` (default `120000`), replacing a hardcoded `45000`
  (vikunja#703).** This was the only `*_TIMEOUT_MS` in the codebase that could not be
  configured without a rebuild. The budget covers queue wait, model load **and** inference,
  so any call that is the first in longer than the Ollama host's `OLLAMA_KEEP_ALIVE` pays a
  full cold model load inside it — which is what aborted the original report at 45s.
  Verified live: `OLLAMA_SUMMARIZE_TIMEOUT_MS=1500` against the real model aborts at 1.5s and
  reports `kind: "timeout"`, so the knob is wired to the request rather than merely readable.

- **Constrained decoding on the Ollama branch (vikunja#703).** The response contract the
  system prompt has always described in prose is now also enforced by Ollama's `format`
  parameter. The `LLM_BASE_URL` branch does not get it — vLLM/llama.cpp/LM Studio offer no
  equivalent guarantee — so it keeps the regex-then-parse extraction, and the defensive
  per-citation normalisation at the trust boundary stays on both paths regardless. A test
  couples the schema to the prose in the system message, since they are now two statements of
  one shape.

## [3.26.0] - 2026-09-06

### Security

- **Container sub-project dependencies are pinned and audited (audit LOW, 2026-09-06).**
  `docker/adblock-proxy` and `docker/playwright-adblock` are not in the pnpm workspace, so
  `pnpm audit --prod` never saw them — while both are built into **published** images, one an
  unauthenticated forward proxy. A CVE in `@ghostery/adblocker` would have shipped silently.

  Both now commit a lockfile and build with `npm ci` instead of `npm install <caret-range>`.
  That closes the audit gap and a reproducibility one the audit did not raise: the caret range
  re-resolved on every build, so two builds of the same commit could produce different
  dependency trees — which quietly weakens the build-provenance attestation those images
  publish. Both are pinned at `@ghostery/adblocker` 2.18.2.

  CI gains a third audit step, separate from `--prod` and `--dev` for the same reason those
  two are separate: "something we publish in a container is vulnerable" is a different
  question from "something in the npm package is", and merging them makes the first
  invisible. Verified the step can fail — injecting a package.json/lockfile drift makes
  `npm ci` exit 1 with `Missing: left-pad@1.3.0`.

### Fixed

- **A failure is no longer reported as a benign state (vikunja#695, #688, #687's survivors).**
  One change with fourteen sites, not fourteen changes. Three instances of this class shipped
  in a single week, and the build that fixed the first two shipped the next three, so the
  reference implementation written for #690 is now extracted into `src/transport-failure.ts`
  and applied across the codebase. All 38 `catch`-to-benign-value sites in `src/` were
  triaged; the ~20 where the exception genuinely means the data is absent are annotated as
  reviewed rather than changed.

  - `capabilities.ts` gains a third state. The module always documented that it reports
    configuration and never health, then rendered a configured backend as `on=` — which is
    read as "working", and which said `reranker` was on through the entire 4.5h reranker
    outage because a URL was set the whole time. Configured-but-uncontacted now renders as
    `unverified=`. Applied to all ten URL-derived capabilities: fixing `reranker` and leaving
    `cache` is how this class survived three releases.
  - `enumerateDomains` sets `unavailable` instead of returning an empty corpus. Research hit
    this while measuring for the plan that fixes it — a `0` that was an auth failure.
    `domain_stats` now says it could not read the database; the field is declared on the
    output schema, since the advertised JSON Schema emits `additionalProperties: false` and
    an undeclared field never reaches the caller.
  - **`domain-db-maintenance` no longer destroys the restore path.** It wrote whatever
    `enumerateDomains` returned, so a failed scan wrote an *empty snapshot* and made it the
    newest — the one `loadLatestSnapshot` returns and `restore-domain-db` restores from —
    then pruned by retention. At the default retention of 14, fourteen consecutive failed
    runs leave nothing but empty snapshots, each indistinguishable from a genuine backup of
    an empty database. It now writes nothing, prunes nothing and emits no gauges when the
    corpus is unreadable, and exits non-zero. This was not in the ticket.
  - **`applyRestore` no longer reports a dead datastore as skipped records.** A Valkey that
    died after record four counted the remaining 1,287 as "skipped", so `restore-domain-db`
    printed `restored 4, skipped 1287 of 1291` and exited 0 — a failed restore presented as a
    finished one from a mostly-stale snapshot. A transport failure now abandons and reports;
    ordinary per-record failures are still skips.
  - **`robots.txt` failures are no longer indistinguishable from consent.** A 404, a 5xx, a
    missing body and a transport failure all became `allowed: true, reason: "no_robots_txt"`,
    cached for **24 hours**, and written into the domain database via `recordRobotsProbe` as
    a fact about a third party's site. So one bad five-second window asserted for a day that
    a site had no crawl rules. The permissive default is deliberate and unchanged — failing
    closed would stop crawling on every transient blip — but it now reports
    `robots_unreachable`, caches for 5 minutes rather than a day, and records no capability.
    The parser-throw path was also mislabelled `fetch_failed` for a body that was fetched
    successfully; it is now `parse_failed`.
  - `crawl4ai.ts` throws on a 200 carrying neither `results` nor a `task_id` — an
    unrecognised response shape is a version skew or something else answering in the
    backend's place, and `null` there was booked by `runTier` as `empty_result`, the exact
    conflation #690 removed one branch above. An empty `results` array is a real empty answer
    and still returns `null`.
  - `raw.ts`, `solver.ts` (3 sites), `crawl.ts` (2), `kiwix.ts`, `wayback.ts`, `youtube.ts`,
    `reddit.ts`, `llms-txt.ts` and `domain-snapshot.ts` now name the dependency that failed.
    These are cascade and enrichment paths where returning the benign value is correct —
    throwing would turn a degraded result into no result — so what changed is that they stop
    doing it silently.

- **Stale-schema domain records are reaped (vikunja#688).** Re-measured through the
  configured `VALKEY_URL` rather than taken on trust — the ticket's numbers were the
  developer's own and research could not confirm them. They hold: 1,295 keys, of which
  1,196 (92.4%) carry a superseded schema across four generations (122 at schema 2, 475 at
  4, 436 at 5, 163 at 6) against 99 current. `domain-db-maintenance` now deletes them.

  These records are already unreachable — every read goes through `parseDomainRecord`,
  which gates on `schema_version` — so this changes no observable behaviour. It is safe
  against the snapshot path for the same reason plus a second one: stale records never
  enter a snapshot, and `isStructurallyValidRecord` would reject them on restore anyway.

  The reap **re-reads every key immediately before deleting it** and drops any that no
  longer carries a superseded schema. That is not defensive padding. The key list is built
  during the scan and the delete happens after the snapshot and prune, in a process whose
  fetch path is writing domain records throughout — a domain fetched in that window has its
  record rewritten at the current schema under the same key, and deleting it on the
  strength of the earlier read would destroy live data.

  Why it is worth doing: the scan is bounded by `DEFAULT_MAX_KEYS` (5000). On the measured
  trajectory a sixth and seventh generation crosses that bound, at which point `truncated`
  goes true and the aggregate silently begins describing a subset while still being read as
  a total — the same defect class as the rest of this release, arriving by a slower route.

- **Build provenance was never missing (vikunja#689).** The ticket reported `referrers=0`
  on both published images and concluded `push-to-registry: true` was a no-op. Diagnosed
  before changing anything: neither hypothesised cause holds. GHCR does not implement the
  OCI referrers *API* — `GET /v2/<name>/referrers/<digest>` returns `404 MANIFEST_UNKNOWN`
  for a digest that exists and carries an attestation — and uses the spec's fallback tag
  scheme instead, publishing the referrers index under `sha256-<digest>`.

  Verified across both images and both releases: three fallback tags on `searxng-mcp`, two
  on `searxng-mcp-reranker`, each carrying a sigstore bundle with
  `predicateType: https://slsa.dev/provenance/v1` and timestamps matching their publish runs.

  So the plan's recommendation — drop `push-to-registry: true` — would have deleted a working
  supply-chain feature to make a false measurement consistent. The line stays, with a comment
  recording why it must not be removed on the strength of a 404, and `docs/deployment.md` now
  explains how to read the registry copy. The `referrers=0` reading was itself a query against
  an unserved endpoint reported as an empty answer: the same defect class as everything else
  in this release, which is why it was checked rather than acted on.

- **Compose hardening retrofitted to the two top-level files (vikunja#693).** `cap_drop:
  [ALL]`, `security_opt: [no-new-privileges:true]` and memory/CPU limits on all ten services;
  `read_only: true` only where it was verified by running the service. Directive counts went
  from 0 and 0 to 51 and 7.

  Every setting was probed against a **green no-hardening baseline first**, which is what
  made the results mean anything. Four things a diff read would have got wrong:

  - **`cache` and `firecrawl-redis` need two capabilities back.** Both drop privileges with
    `setpriv`, so a bare `cap_drop: [ALL]` kills them with `setpriv: setresuid failed:
    Operation not permitted`. `cap_add: [SETUID, SETGID]` fixes both.
  - **`crawl4ai` gets no `read_only`.** Three configurations were run and none is fit to
    ship: `/tmp` alone crash-loops gunicorn on `/home/appuser/.crawl4ai`; adding that path
    serves but still errors on `/home/appuser/.gunicorn`; a tmpfs over the whole home
    directory logs clean and leaves the service unhealthy and unreachable.
  - **`ollama` gets no `read_only`** — verified failing both with and without a tmpfs.
  - `nats` needs `read_only` *and* a writable `/tmp`; `read_only` alone exits 1.

  `kiwix`, `firecrawl-api` and the renderer carry `cap_drop` and the limits but no
  `read_only`: they could not be started here (no `.zim` corpus, no API keys, Chromium
  sandbox), so it is recorded as unverified rather than assumed safe.

  Containers also no longer run as root. `cache`, `firecrawl-redis`, `nats` and `ollama` are
  pinned to uid 1000 and `reranker` to 10001; the rest already run as a non-root user
  declared by their own image, which is recorded in a comment rather than overridden with a
  guessed uid. Pinning the user turned out to make the hardening *smaller*, not larger: with
  `user:` set, the `setpriv` privilege-drop in the Dragonfly and redis entrypoints is never
  attempted, so the `SETUID`/`SETGID` capabilities they needed without it are no longer
  granted at all. Verified both ways, and all five re-verified serving afterwards —
  `cache` and `firecrawl-redis` answering `PONG` as uid 1000, `reranker` reporting
  `model_loaded: true` as uid 10001.

  Also fixed while running it: the reference `cache` command line could not start on a large
  host at all. Dragonfly sizes io threads to the core count and refuses to boot if
  `maxmemory` is below 256MiB per thread — on a 32-core machine `--maxmemory=2gb` exits with
  "There are 32 threads, so 8.00GiB are required", with no hardening involved.
  `--proactor_threads=4` is now pinned in both files.

- **Tier-1 adblocking now applies to the renderer this project actually uses (vikunja#696).**
  `docker/playwright-adblock/` layers EasyList + EasyPrivacy onto
  `ghcr.io/firecrawl/playwright-service`, Firecrawl v2's renderer.
  `docker/puppeteer-adblock/` targets the **v1** renderer, and searxng-mcp defaults to
  `FIRECRAWL_API_VERSION=v2` — so on every v2 deployment, tier-1 adblocking was simply
  absent. This is an **upgrade of upstream's existing `AD_SERVING_DOMAINS` token list, not a
  new feature**; that list still applies underneath, because the hook defers to it.

  **The dangerous part, and why the acceptance test is not "are ads blocked".** The hook
  installs a request interceptor in front of Firecrawl's in-browser SSRF guard. Playwright
  runs handlers in reverse registration order and `route.continue()` dispatches without
  invoking the rest, so a handler that calls `continue()` silently deletes
  `assertSafeTargetUrl`. Every path out of this handler ends in `abort()` or `fallback()`.

  This is not theoretical: `@ghostery/adblocker-playwright`'s own `enableBlockingInPage()`
  registers `page.route('**/*')` — page routes outrank context routes — and calls
  `route.continue()`. Using the library the obvious way *is* the vulnerability. The hook
  therefore reuses its matching via `fromPlaywrightDetails()` + `match()` while keeping
  control of the disposition.

  `verify-ssrf-guard.sh` asserts upstream's handler still executes, then builds a
  deliberately broken variant and asserts the signal disappears. Measured:

  | build | `/scrape` | upstream handler ran? |
  |---|---|---|
  | shipped (`fallback`) | HTTP 200 | yes |
  | regression (`continue`) | HTTP 200 | **no — guard gone** |

  Both return 200, both render, both block ads. That is the whole point.

  Filter lists are **baked into the image**. Fetching them at startup crashed the service
  outright in testing — undici threw `AssertionError: assert(!this.paused)` from inside its
  own parser, asynchronously and past any `.catch()`. Same reasoning as vendoring
  FlashRank's model in v3.25.0.

  `docker-compose.full.yml` repoints its renderer at the new build (note port 3003, not
  3000). `docker/puppeteer-adblock/` is kept for v1 adopters and marked v1-only.

- **`adblock-proxy` and `playwright-adblock` are published images (vikunja#697, #696).**
  `adblock-proxy` was the last stack component with no published image; the reference
  deployment built it from an absolute path into a developer's working tree, which is not an
  adoption path. `docker-compose.full.yml` now pulls it, matching what the reranker already
  did, and `docker/adblock-proxy/docker-compose.yml` is added for standalone use — with a
  pinned `name:` and no `container_name:`, because Phase 1's lesson applies to every new
  compose file here.

  Both smoke tests assert the **contract**, not the boot. The adblock-proxy test was drafted
  wrong first and is worth recording: it used a local nginx origin and
  `http://doubleclick.net/ad.js`. Both are refused by `ssrf.js` — the container origin
  resolves to a private address, and this host's resolver blackholes ad domains to `::` — so
  **both returned zero bytes and the "is it blocking ads?" assertion passed for every URL,
  blocked or not.** It proved nothing. The shipped version uses a public origin for the
  forwarding case, a URL EasyList actually matches for the blocking case, and asserts on
  *which mechanism the log reports*, because an empty response alone cannot distinguish an
  adblock hit from an SSRF refusal.

  `docker/adblock-proxy/README.md` states the intended placement plainly: it is an open
  forward proxy with no authentication, and `ssrf.js` is a backstop rather than a substitute
  for keeping the port private. That control is now asserted against the built image — a
  mitigation living in one compose file does not travel with the artefact.

- **vikunja#687 needed closing, not building.** Its premise died in v3.25.0: `648b60e`
  replaced the bare `catch { return null }` at `crawl4ai.ts:197` that the ticket describes.
  What survived was the *class*, in other files, which is what the above addresses.


## [3.25.1] - 2026-09-06

Patch for a trap shipped in v3.25.0. Released on its own, ahead of the rest of the
observability work, because the defective file is published and destroys production
containers on a host that already runs a stack of the same name.

### Fixed
- **`docker compose down` in `docker/reranker/` removed another stack's containers**
  (vikunja#694). Compose derives the project name from the directory basename, and both this
  directory and the conventional deployment directory are called `reranker`. Project names are
  global to the Docker host, so `down` here matched the *other* stack's containers by label and
  removed them — no warning, no prompt. That is how a production reranker was removed for ~4.5h
  on 2026-09-06. The project name is now pinned with a top-level `name: searxng-mcp-reranker`,
  which decouples it from the directory entirely.

  Measured rather than reasoned: with the v3.25.0 file in a directory named `reranker`,
  `docker compose down --dry-run` reports `Container reranker Stopping / Stopped / Removing /
  Removed` against the live production container. With the fix, from the same directory, it
  matches nothing. Clone-and-up now starts a second container
  (`searxng-mcp-reranker-reranker-1`, healthy, `model_loaded: true`) beside a running
  production reranker, and tearing the clone down leaves production serving.

  **Note the ticket's stated mechanism was wrong, and the fix it prescribed would not have
  worked.** `container_name` was blamed, but a fixed container name causes `up` to fail
  *loudly* with a name conflict; it is the directory-derived *project* name that makes `down`
  destructive and silent. Deleting `container_name` alone would have left this behaviour
  untouched — and made `up` from a clone silently adopt the production container instead of
  erroring.
- **`container_name: reranker` removed** from the same file. It is the loud half of the same
  collision: `up` fails with a conflict whose suggested remedy is `docker rm -f reranker`,
  which is the other way the outage happened. A comment records why it is absent.
- **`docker-compose.full.yml` and `docker-compose.example.yml` pinned to `name: searxng-mcp`**,
  matching their conventional default, so neither can inherit a colliding project name from
  whatever a clone directory is called.

### Changed
- The standalone reranker's host port is now `RERANKER_HOST_PORT`, defaulting to `8787`. The
  default is unchanged so the copy-paste path still works; the variable exists so a host
  already serving 8787 has a documented way out that is not "remove the other container".

## [3.25.0] - 2026-09-06

**Fetch tier 2 was failing 100% of crawls and is restored.** Not a regression introduced here —
it had been dead for as long as `ADBLOCK_PROXY_URL` was set, and was invisible because the tier
recorded every backend failure as an ordinary empty result. The rest of the release makes the
client safe for a Crawl4AI 0.9.3 server upgrade and vendors the reranker, which until now was
documented but unobtainable.

### Fixed
- **Tier 2 crawled nothing, and said nothing** (vikunja#690). Every request carried
  `proxy_config: {server: ADBLOCK_PROXY_URL}`. That proxy address is resolved by *Crawl4AI*, in
  Crawl4AI's container — not by this process — and `adblock-proxy` sits on a network Crawl4AI is
  not on. `getent hosts adblock-proxy` from inside Crawl4AI does not resolve, so every crawl
  returned `net::ERR_PROXY_CONNECTION_FAILED`. Confirmed against the live backend with a
  control: the identical request without the field succeeds. The field is gone. Tier 3's use of
  `ADBLOCK_PROXY_URL` is unchanged and does work, because tier 3 resolves the proxy in-process —
  the two look alike and are not the same thing, which is why the reasoning now sits in a
  comment at the call site.
- **Tier 2 reported backend failures as "attempted, no content"** (narrows vikunja#687). It
  returned `null` for non-2xx responses, failed jobs, poll timeouts and transport errors alike,
  and `runTier` books `null` as `empty_result`. A total outage was therefore indistinguishable
  from pages that happened to be empty — which is how `ERR_PROXY_CONNECTION_FAILED` sat in the
  response body for weeks without anyone seeing it. Tier 1 always threw here; tier 2 now does
  too, and returns `null` only for a genuinely empty result. Two details decide whether the
  reason is usable: the `net::ERR_*` token is lifted out of Crawl4AI's traceback and led with,
  so it survives the 200-char bound applied downstream, and transport failures report
  `cause.code` (`ECONNRESET`, `ENOTFOUND`, …) rather than Node's bare `"fetch failed"`.
  #687 is **narrowed, not closed** — this fixes the concrete instance; whether the general
  swallow-the-error defect survives elsewhere needs its own evidence.

### Changed
- **Crawl4AI target version 0.8.6 → 0.9.3** (vikunja#691), established by probing a scratch
  0.9.3 rather than by reading the changelog. The synchronous response shape is unchanged —
  0.9.x was billed as an untested third possibility and is not one. `crawler_config` still
  passes the trust boundary that rejects `proxy_config`, so selector tuning survives. Both
  OpenAPI fixtures are kept and both asserted: this client ships *before* the server upgrade, so
  "works on 0.9.3" must not quietly become "no longer works on 0.8.6".
- **A tokenless 0.9.x server is now called out when it refuses a request.** On 0.9.x with no
  `CRAWL4AI_API_TOKEN`, Crawl4AI binds the *container's* loopback: `docker ps` reports healthy,
  the container's own `/health` returns 200, and the published port answers with a connection
  reset. `/health` is unauthenticated even when a token is set, so no healthcheck anywhere
  distinguishes it. searxng-mcp now explains this the first time a crawl is refused, covering
  both shapes the failure takes — HTTP 401, and a connection reset with no status at all. It
  fires on an observed failure rather than pre-emptively, so it stays silent against the 0.8.6
  that is still deployed.
- **0.9.x's generic 5xx `correlation_id` is surfaced** in the tier failure reason, ahead of the
  prose so truncation cannot remove it. Without it a 0.9.x server error carries no way to find
  the real cause in the server's own logs. A 422's array-shaped `detail` is no longer dropped.

### Security
- **The reranker container is hardened and its requests are bounded.** `cap_drop: ALL`,
  `no-new-privileges`, a read-only root filesystem, an explicit non-root user, and mem/cpu
  limits; plus caps on document count (1000), document and query length (20000 chars) and
  request body size (4 MB), all env-tunable. The service has no authentication by design and
  reranking is CPU-bound on caller-supplied text, so an uncapped request was a denial-of-service
  surface for anything that could reach the port. Defaults were measured against the live
  SearXNG that feeds it — ~30 documents of ~430 chars, ~6.7 KB per rerank — leaving 30–600×
  headroom, so normal traffic cannot reach them. Oversized documents are truncated rather than
  rejected, since anything past the cap is already beyond FlashRank's 512-token window.
- **Crawl4AI's relayed error text is recorded as its own accepted risk** rather than inheriting
  the v3.24.0 acceptance, which was scoped to Firecrawl's `data.error`. Same trust model,
  separate row, per SC-23.

### Added
- **The reranker ships in this repo** (vikunja#692), at `docker/reranker/`, and is published as
  `ghcr.io/tadmstr/searxng-mcp-reranker`. `docs/configuration.md` previously pointed adopters at
  another repository's `docker/reranker/`, which tracks one file — a compose file saying
  `build: .` with no Dockerfile beside it. Following the documented path produced a build
  failure, on the single feature separating this project from every other SearXNG MCP server.
  Acceptance was a fresh clone and `docker compose up`, with no reference to any other repo.
- **The reranker model is baked into the image.** A first-run download leaves the reranker
  absent for 30–60s on every fresh boot, and searxng-mcp silently falls back to SearXNG's
  ordering behind one throttled log line. ~100MB of image buys a container ready in ~2s that
  needs no network to start — verified under `docker run --network none`, which is a test the
  pre-bake cannot pass if the model is missing. Its CI smoke test asserts that documents come
  back *reordered* with `relevance_score`, not merely that the container started.

## [3.24.0] - 2026-09-06

Consolidated fix pass closing ten tickets (build `searxng-mcp-fix-pass-2026-09`). **PDF
fetching worked for no one and now works** — the headline change is a deletion, not a feature.

### Fixed
- **PDFs were routed to the one tier that cannot read them** (vikunja#682). A fast path in
  `fetch.ts` matched `.pdf` on the pathname and dispatched straight to tier 2, on a comment
  asserting *"Firecrawl can't extract PDF text"*. That was true of trieve/firecrawl v0.0.55 and
  false of the v2 backend deployed since. Crawl4AI, meanwhile, renders the PDF in a browser,
  finds no text nodes and trips its own anti-bot heuristic — and the resulting `null` was
  reported as `"CRAWL4AI_URL not configured"` on containers where it plainly was, sending
  investigators to check config that was already correct. The fast path is gone; PDFs take the
  ordinary cascade and tier 1 serves them.
- **`isPdfUrl` removed with it.** Suffix matching was never the right predicate — it missed
  every PDF served from an extensionless URL, and those hit the tier-3 rejection instead. PDF
  handling is now keyed on `Content-Type` **plus** the `%PDF-` body signature, so a page
  mislabelled `application/pdf` is extracted rather than hard-failing.
- **The tier-3 rejection no longer says "use Crawl4AI"** — wrong twice over, since Crawl4AI
  cannot parse PDFs either and reaching tier 3 means tier 1 already declined. It now names the
  actual cause and differs by backend version.
- **Every tier-1 scrape failed under `FIRECRAWL_API_VERSION=v1`** (vikunja#649). `formats` was
  an unconditional `["markdown", "html"]`, but v1's enum is `markdown | rawHtml | screenshot`
  and it rejects `html` with a 400 that fails the whole scrape. The read side had the mirror
  defect. Both are now keyed on the version — latent under v2, live on any rollback.
- **The crawl4ai job poll was broken two ways** (vikunja#684). The route `/task/{task_id}` does
  not exist on 0.8.6 — it 404s, and the miss was indistinguishable from a page with no content.
  The response shape had also changed: a completed job nests the crawl result one level deeper
  than the old code read, so fixing only the route would have turned a 404 into a 200 that still
  produced no text. Both fixed; the older flat shape is still accepted. A 404 now logs, naming
  the targeted crawl4ai version.
- **The outbound User-Agent lied on every request from three modules** (vikunja#641).
  `llms-txt.ts` claimed 3.8.0; `reddit.ts` and `youtube.ts` both claimed 3.15.0. All now use the
  shared constant built from `package.json`, and a test rejects any hardcoded
  `searxng-mcp/<semver>` literal in `src/` — this was the second round of the same drift.

### Changed
- **A failed fetch now says why, per tier** (vikunja#682 part 4). `"All fetch tiers failed"` was
  equally consistent with nothing being configured, a backend being down, and the page genuinely
  having no content. The error now names each tier and what happened to it — distinguishing
  `skipped (not_configured)` from `attempted, no content` from an upstream error. Upstream error
  text is bounded to 200 characters.
- **`domain_stats` reports the window it actually measured** (vikunja#686). The aggregate header
  printed a constant `"30d window"` from a TTL ceiling, not a measurement period — against the
  live database it would have claimed thirty days over a window 33 hours old. It now renders the
  real elapsed window and the schema version, both also exposed in `structuredContent`.
- **Thin samples no longer render as percentages.** Below five attempts a single outcome moves
  the rate by at least 20 points, so `0% ok (0/2)` and `0% ok (0/50)` read alike while being
  wholly different findings. Under the threshold this now shows `insufficient data (0/2)`;
  `no data` stays distinct.
- **README split** (vikunja#683). 905 lines / 70KB down to ~190, with the reference material
  moved to `docs/` behind an index. Adds a "Why searxng-mcp?" comparison table. The npm package
  now ships `docs/`, so its README's links resolve.

### Added
- **Container image published to `ghcr.io/tadmstr/searxng-mcp`** on every release tag
  (vikunja#681). `linux/amd64`, gated on the same smoke assertions CI runs — `/health`
  unauthenticated, `/mcp` 401/401/200, uid 1000 — executed against the exact image that is then
  pushed, with build provenance attested to the registry. Both `vX.Y.Z` and `X.Y.Z` tags are
  published; floating `X.Y` and `latest` move only for non-prereleases.
- **A per-version Firecrawl capability table** in `src/firecrawl-api.ts`. Four behaviours now
  differ between backends (`actions`, `map`, `pdf`, `htmlFormat`); the existing
  `firecrawlSupportsX` helpers are thin readers over it.

### Security
- **Dev dependency tree is now gated** (vikunja#634). `pnpm audit --prod` covered what ships;
  nothing covered the build and test tooling, and vite carried GHSA-fx2h-pf6j-xcff (high,
  `server.fs.deny` bypass) and GHSA-v6wh-96g9-6wx3 for ten releases. vite 8.0.7 → 8.2.2, and
  `pnpm audit --dev` runs as its own CI step — separate from `--prod`, so a red gate keeps
  meaning one thing.
- Upstream error text relayed in the new per-tier failure reason is length-bounded. Accepted at
  audit as `OE-02`.

### Internal
- Coverage floor raised 72/65/74/74 → 84/77/83/86 against a measured
  85.51/78.54/84.86/87.83 (vikunja#680). The previous floor was set 2026-07-12 and went ten
  releases without moving, so it had come to permit a twelve-point silent regression.
- Tests 883 → 927.

## [3.23.0] - 2026-09-04

Firecrawl v2 client behind a configuration axis (build
`firecrawl-upstream-2026-09-p2-searxng-client`, part 2 of 4; closes vikunja#644). searxng-mcp
can now target either the legacy v1 backend or upstream Firecrawl 2.x, selected by
`FIRECRAWL_API_VERSION`. **The default is `v1`, so an upgrade changes nothing in the live
fetch path.**

### Fixed
- **`crawl_site`'s Firecrawl phase had never once succeeded** (vikunja#644). `crawl.ts` called
  `/v2/crawl` and `/v2/crawl/{id}` while the deployed backend serves only `/v1`, so every call
  404'd — and `crawl_site` swallowed the 404 into its sitemap fallback and kept returning
  healthy-looking manifests, which is why a wholly dead code path survived the life of the
  feature. `src/tiers/firecrawl.ts` had the same URL built correctly, one file away.
- **Both call sites now derive their path from one helper** (`src/firecrawl-api.ts`) instead of
  each hardcoding a version prefix. The two files could disagree because nothing made them
  agree.

### Added
- **`FIRECRAWL_API_VERSION`** (`v1` | `v2`, default `v1`). An unrecognised value **throws at
  startup** rather than falling back — a silent fallback would rebuild the exact failure above.
- **`/v2/map` as a `crawl_site` phase**, ahead of the hand-rolled sitemap parse and skipped
  entirely under `v1`. Purpose-built for the same job, and it copes with sites whose sitemap is
  absent, stale or split across nested indexes.
- **A `crawl` slot in `tier_stats_30d`** (schema 6 → 7). `crawl_site`'s Firecrawl phase had no
  slot, so `domain_stats` could not show it — no amount of reading the numbers would have
  revealed #644. Non-2xx responses from the crawl start, the crawl poll and the map endpoint
  are now logged and recorded with a typed reason instead of vanishing into the fallback.
  Existing records are rebuilt fresh on the bump, as with every bump before it.
- **`FIRECRAWL_WAIT_FOR_MS`** (default `2000`), the bound on the `v2` `wait_for_selector`
  downgrade below.
- **A page-level status check under `v2`.** v2 returns a 200/`success: true` envelope wrapping
  an error page, with the page's own status under `data.metadata.statusCode`; that used to land
  in `domain_stats` as a tier-1 success and cache the error page as content. Applied under `v2`
  only — adding it to `v1` would change live behaviour, which this build does not do.

### Changed
- **`wait_for_selector` is a semantic downgrade under `v2`.** Upstream Firecrawl implements
  page `actions` in Fire-engine, which is closed-source and cloud-only; every engine a
  self-hosted deployment can reach reports `actions: false`, and a scrape carrying an `actions`
  array is rejected outright with HTTP 400 `SCRAPE_ACTIONS_NOT_SUPPORTED` — the whole request
  fails rather than degrading. Under `v2` the selector is mapped to `waitFor`, a fixed delay,
  which waits on time rather than on the selector. Under `v1` the wait action is unchanged.
  Tier 2 (Crawl4AI) still supports real selector waits and the cascade reaches it.

### Documentation
- **The README's tier-1 adblock section described a deployment that may not exist.** It
  presented the `docker/puppeteer-adblock/` CDP hook as unconditionally live and gave a rebuild
  command against a compose path that does not exist. The image is real and
  `docker-compose.full.yml` does build it, but it reaches a stack only if that stack builds it,
  and it is Puppeteer-specific — upstream Firecrawl 2.x uses Playwright, so it is not part of a
  `v2` stack at all. Rewritten to say when it applies, when it does not, and how to check
  rather than assume.
- Documented the `v2` capability boundary: no `actions`, no screenshots, no stealth proxy, and
  no LLM-backed scrape formats on a self-hosted deployment.

## [3.22.0] - 2026-09-03

Cap every read (build `searxng-mcp-bounded-reads-2026-09`, vikunja#638; closes vikunja#423).
Finishes propagating the bounded-read pattern SXNG-23 introduced and only half-applied: every
site that reads a response or request body now stops at a limit instead of buffering the whole
thing and checking its size afterwards.

### Fixed
- **`readBoundedText` had three defects of its own**, fixed before propagating it anywhere.
  Its `!reader` fallback did `(await res.text()).slice(...)` — an unbounded read sitting in the
  fallback path of the fix — and now returns `""`, failing closed. It counted bytes while
  reading and then sliced *characters* off the decoded string, so for any multi-byte body the
  trailing slice could not cut anything the loop had not already bounded; truncation is now
  byte-based end to end. And it hardcoded `RAW_HTML_MAX_BYTES`, so a caller with its own
  ceiling could not express one — there is now an optional limit parameter.
- **Four fetch-side sites buffered whole third-party bodies before capping** and now read
  bounded: the `llms-full.txt` probe (`llms-txt.ts`), the GitHub raw-content and two GitHub API
  reads (`tiers/github.ts`), and the Firecrawl crawl poll (`crawl.ts`).
- **The `llms-full.txt` ceiling was 200 MB**, checked *after* `res.text()` had already
  materialised the body — roughly 400 MB resident at UTF-16. Now 64 MB, checked during the
  read. The read deliberately goes one byte past the ceiling so an oversized document is still
  *detected* as oversized and reported absent; capping at exactly the limit would truncate it
  to the limit, pass the size check, and serve a partial document as if it were complete.
- **The L1 body cache refused the one document it existed for.** `L1_MAX_BYTES` (10 MB) and
  `MAX_SIZE_BYTES` (200 MB) were independently chosen and disagreed, so a document in between
  was accepted, written to Valkey, and then rejected by the in-process cache on every session —
  `docs.anthropic.com/llms-full.txt` is 40.3 MB and hit this every time. Worse, `l1Set` ran its
  eviction loop before discovering the body would not fit, so one oversized document drained
  every other entry to make room that could not exist. The two constants are now tied together,
  and `l1Set` checks whether a body can ever fit before evicting anything.
- **The HTTP transport read request bodies unbounded** (vikunja#423) — a `for await` into
  `Buffer.concat` with no ceiling. Now bails on the chunk that crosses the limit and answers
  `413`. **This is a robustness fix, not an exposure fix.** The ticket reads as an
  unauthenticated DoS and it is not: the bearer gate runs before the body is read, the token is
  set in production, and this path is only reachable before a session exists. What it actually
  closes is a *credentialed* caller — a buggy agent, a runaway retry — being able to OOM a
  container that now serves every agent. The gate ordering is asserted by a test rather than
  left to this paragraph.

### Added
- `HTTP_MAX_BODY_BYTES` (default 1 MB) — maximum request body on the pre-session `initialize`
  path. Named and parsed like `HTTP_MAX_SESSIONS` / `HTTP_SESSION_IDLE_TIMEOUT_MS`.
- README **Bounded reads** section recording every read and its limit, that the bound is on
  bytes *retained* rather than bytes transferred, and the one limitation this repo cannot fix —
  the MCP SDK's own `handleRequest` body read, reachable only post-authentication.
- `sendJsonRpcError` takes an optional completion callback. The 413 path destroys the socket
  from it rather than on the following line, so the client cannot receive a bare connection
  reset in place of the error if that response body ever grows past a synchronous flush.

### Changed
- `MAX_SIZE_BYTES` 200 MB → 64 MB. This is a capability boundary, not only a memory one: it
  changes which documents the llms.txt fast path accepts. 64 MB was chosen against the measured
  sizes of all six allowlisted origins rather than the single-digit-MB figure originally
  proposed, which would have dropped `docs.anthropic.com` (40.3 MB) off the fast path entirely.

### Notes
- Reads from first-party SearXNG and Ollama are deliberately left unbounded and documented as
  such — not attacker-influenced, and bounding them would add ceremony without changing a
  threat.
- Tier tests for raw, solver, wayback and GitHub were mocking responses with `body: null`,
  which meant they had been exercising the no-reader fallback rather than the streaming read
  those tiers use in production. Retargeted onto real body streams.

## [3.21.0] - 2026-09-03

Search hardening (build `searxng-mcp-search-hardening-2026-09`, vikunja#144; closes vikunja#637).
Closes the last hard single point of failure, adds a relevance floor, makes the search histogram
interpretable, and fixes the `domain_stats` output-schema contract so it cannot drift again.

### Added
- **Multi-instance SearXNG failover** (vikunja#144). `SEARXNG_URL` now accepts an ordered list of
  interchangeable replicas separated by `,` or `;`. Both separators are taken because the
  comparable server (`ihor-sokoliuk/mcp-searxng`) documents `;`, and accepting only one would
  silently collapse that syntax into a single bogus instance. **A scalar value behaves exactly as
  before** — one request, one host, no health lookup, no added cache traffic, same 10s bound.
  Three properties worth knowing:
  - The timeout budget is **total, not per instance** (`SEARXNG_TOTAL_TIMEOUT_MS`, default 10000,
    with `SEARXNG_ATTEMPT_TIMEOUT_MS` as a per-instance ceiling). Iterating N replicas at 10s each
    would make a total outage take *longer* to report the more replicas you added.
  - Health state lives in the cache rather than in process memory, so one process's discovery of a
    dead instance informs the next call. It deprioritises, never removes: a failed instance goes to
    the back for `SEARXNG_UNHEALTHY_TTL_SECONDS` (default 30), and if every instance is marked down
    the full list is still tried. Fail-soft — a cache outage degrades to "try every instance in
    configured order", never to an error.
  - Failover is **loud**: a `search.failover` NATS event plus a throttled stderr line. A silent
    failover is indistinguishable from a healthy primary, which is how a half-dead deployment goes
    unnoticed for weeks.

  Fan-out is deliberately not implemented — it needs meta reconciliation with no obvious right
  answer (if two instances return different `answers`/`infoboxes`, which wins?), and `searxSearch`
  already merges across expanded query variants.
- **`min_score`** on `search`, `search_and_fetch` and `search_and_summarize`: a relevance floor
  applied after reranking, absent by default. It filters on the **raw cross-encoder
  `relevance_score`**, not on the value used for ordering — that sort key is
  `relevance_score + RERANK_RECENCY_WEIGHT * recencyScore(...)`, which with the default weight of
  0.15 ranges over 0–1.15, so filtering a "minimum relevance" parameter on it would quietly make it
  mean "relevant enough *or* recent enough". Filtering runs before the top-N slice, so the floor
  never costs a result that cleared it.

  Two measured caveats are in the parameter description and the README, because without them the
  knob is misleading. Probed against the local FlashRank service on "how to configure nginx reverse
  proxy": nginx reverse-proxy guide 0.998, Apache `mod_proxy` 0.967, nginx install page 0.0028,
  banana bread recipe 0.0000151. The distribution is strongly bimodal, so anything in roughly
  0.01–0.9 behaves the same and **0.5 is not a midpoint** (use 0.01–0.1); and a high score means
  topically *related*, not correct — an Apache page scored 0.967 on an nginx query. Thresholds are
  model-dependent and not comparable across rerankers. With the reranker unavailable `min_score`
  becomes a no-op with a throttled warning, since returning unfiltered results silently would imply
  a floor that was never applied.
- **A `tool` label on the search histogram and counter.** All three search tools record into one
  `search` histogram that carried only `profile`, and their normal ranges differ by roughly 3x — a
  plain `search` is bounded around ~17.5s while `search_and_summarize` routinely reaches ~50s. The
  observed 7-day maximum of 51.6s was therefore uninterpretable: routine for one tool, alarming for
  another.

### Fixed
- **`domain_stats` was dead on every call** from a solver-enabled deployment (vikunja#637), failing
  with `Additional properties are not allowed ('solver' was unexpected)` since v3.19.0.

  The root cause was not a missing key. The payload is *derived* from `TIER_SLOT_KEYS` in both tool
  modes, while `AllTiersOutputSchema` hand-listed five of the six slots — so the fix is to derive
  the schema from the same constant rather than to add `solver` to the list, which would have
  guaranteed a repeat at the next tier slot. Every slot is now optional: `tier4` requires
  `WAYBACK_ENABLED` and `solver` requires `SOLVER_ENABLED`, so making them required only inverts
  which deployments break — `tier4` already carried this defect latently.

  `DomainRecord["tier_stats_30d"]` is now also derived from `TIER_SLOT_KEYS`. It was a third
  hand-maintained copy of the same closed set, with `newRecord()` as a fourth; as a mapped type the
  compiler rejects any writer that misses a slot.

  735 tests were green while the tool was 100% dead, because the three `domain_stats` assertions use
  `toMatchObject`, which is non-exhaustive. The new test does **not** use `.parse()`, and that is
  the point: server-side the SDK calls zod's `safeParseAsync`, and `z.object()` is *strip*, not
  *strict* — it silently drops an unrecognised key and succeeds. A `.parse()` test would have passed
  on the broken build. What actually rejected the call was the client validating against the
  advertised JSON Schema, so the tests validate real payloads against
  `toJsonSchemaCompat(...)` using the SDK's own converter and validator.
- **Search latency is now recorded on the failure path.** The `catch` previously incremented only
  `errors_total`, so a search that failed after 40s and one that failed instantly were
  indistinguishable — precisely the question this histogram was consulted about during the 300s
  stall. Errors carry `outcome: "error"` rather than being folded in unlabelled, so they do not skew
  the success p99.

  **This does not make the histogram able to see a hang, and does not claim to.** Both the success
  and failure recordings happen after `await fn()` settles, so a call that never returns still
  records nothing at all. Closing that gap needs a watchdog timer independent of the awaited
  promise, which is out of scope here.
- **Four pre-containerization claims in the README**, each checked against the running container:
  `schema_version 5` (it is 6, and the same paragraph already described the 5→6 bump); "runs as
  several concurrent per-agent stdio children" (one shared container since vikunja#149/#321);
  "stderr is the only telemetry sink wired on the deployed PM2 process" (wrong twice — the
  deployment is Docker, and OTel and NATS are both wired); and "clean PM2 restart" (the container
  runs `restart: unless-stopped`). `src/log.ts` carried the same stale claim in its header comment
  and is fixed too.

### Changed
- `SEARXNG_URL` entries that are not valid http(s) URLs are dropped with a warning rather than used
  verbatim. This catches an unset `${SEARXNG_URL}` interpolating to the *literal* placeholder rather
  than to empty. If no entry survives, the default is used and said so loudly — refusing to boot
  would turn one bad env var into a total outage. Repeated entries are de-duplicated so a repeat
  cannot spend the shared timeout budget twice on a host that just failed.
- `ajv` is now an explicit devDependency. It was reachable only as an auto-installed peer of the
  MCP SDK, which is not a dependency the new schema-contract tests should rest on.

### Security

- **Basic-auth credentials in `SEARXNG_URL` are extracted into an `Authorization` header.** Found by
  the security audit of this build. Node's `fetch` refuses a URL containing userinfo *synchronously*,
  before any network I/O, and embeds the whole URL — password included — in the resulting
  `TypeError`'s own message. So a credentialed instance had two problems at once: it could never
  serve a single search, and the password reached every sink that forwards an error message. That
  is the stderr failover line, the `search.failover` NATS event, the generic `error` event (which
  fires on the single-instance path too), the OTel span exported over OTLP, and the error returned
  to the calling agent. Credentials are now lifted out at parse time, so `SEARXNG_URLS` is
  credential-free by construction, and error messages are scrubbed at the generic sinks rather than
  at each call site.

  The test that was supposed to cover this mocked `fetch`'s rejection as a generic `Error`, whose
  message can never contain a URL — it asserted the right property against the wrong failure shape.
  The replacement mocks nothing: real `fetch`, real servers, real refused connections.

### Not included
- **`pageno`** was descoped and is tracked as vikunja#639. Pool-and-slice is the right design, but
  it makes the pool size depend on the requested page, and the cached value records no pool size —
  so a page-1 entry cannot be distinguished from an exhausted one. That is a cache-schema change
  with back-compat implications, not a parameter addition, and it deserves its own audit rather
  than riding along at the tail of this branch. The ticket carries the live measurements taken
  during the assessment (SearXNG returns 32 results on page 1 and 20 thereafter, so the current
  `min(numResults * 3, 20)` cap — not SearXNG's page size — is the binding constraint).

## [3.20.0] - 2026-09-03

Only SearXNG is required, and the code now says so as well as the README (build
`searxng-mcp-lite-mode-2026-09`, vikunja#636). `README.md:160` claimed "SearXNG and Firecrawl are
required" while `README.md:16` correctly said only SearXNG is. The stricter claim was wrong:
`runTier` converts every tier failure into a miss rather than a fatal, and tier 3 is a raw HTTP
fetch plus Readability running wholly in-process. Verified end to end — with Firecrawl, Crawl4AI,
the cache and the reranker all dead, `fetchPage` returns clean extracted content via tier 3.

### Added
- **`FIRECRAWL_ENABLED` and `CRAWL4AI_ENABLED`**, both defaulting to `true` and read as
  `!== "false"`, matching the existing `YOUTUBE_TRANSCRIPT_ENABLED` / `REDDIT_FASTPATH_ENABLED`
  convention. A deployment that sets neither behaves exactly as v3.19.1 did. Deliberately *not*
  derived from whether `FIRECRAWL_URL` was explicitly set: it defaults to `http://localhost:3002`,
  so sniffing the env var would have silently disabled tier 1 for anyone already running Firecrawl
  on the default port — a breaking change dressed as a fix.
- **A startup capability line** naming which of tier1/2/3, cache, reranker, LLM, Kiwix, Hister,
  solver, Wayback, OTel and NATS are configured. It reports configuration, never reachability —
  nothing is probed, so it cannot delay or fail startup. This is the operator's answer to "why is
  quality worse than I expected", which until now had to be guessed at.

### Fixed
- **Tier 1 had no unconfigured guard, unlike tier 2.** `firecrawlScrape` always attempted
  `FIRECRAWL_URL`, so a Firecrawl-less deployment paid a failed connection on every fetch — cheap
  on loopback (ECONNREFUSED), but a routable-but-dead host costs the full 15s
  `AbortSignal.timeout`. With `FIRECRAWL_ENABLED=false` no connection is attempted at all,
  confirmed against a stub listener that counts hits, with the switch left on as the negative
  control.
- **Unconfigured tiers no longer pollute the domain capability database.** Tier 2's null return
  still booked a `miss` through `runTier`, so `tier_stats_30d` accumulated failures meaning "not
  deployed" rather than "tried and failed" — and those same numbers drive `computeTierSkips`
  routing and `domain_stats` output, so the pollution was never cosmetic. Three lite-mode fetches
  measured before and after: **tier1 3 attempts/3 fail and tier2 3 attempts/3 fail, against 0 and 0
  after**, with tier3 3/3 in both. At ten attempts those fabricated failures would have crossed the
  30% threshold and started skipping tiers on the strength of a service that was never installed.

### Changed
- **`not_configured` is a third `SkipReason`** alongside `operator_override` and
  `low_success_rate`, so unconfigured tiers route through the existing skip machinery — the
  `searxng.fetch.tier.skipped` event, the `searxng_fetch_total{outcome=skipped}` counter and the
  routing filter — rather than a parallel gate. That reuse *is* the stat fix: a skipped tier is
  never recorded as an attempt. `not_configured` takes precedence over both other reasons, since
  an override cannot un-skip a tier there is nothing to call.
- **The `skipped` counter is now labelled with `reason`.** Previously
  `searxng_fetch_total{outcome=skipped}` could not distinguish a tier that was never deployed from
  one that is failing. Three values, so cardinality is unaffected, and queries that do not select
  on `reason` aggregate the same total as before.
- **One behaviour change, and it is the point of the build:** with `CRAWL4AI_URL` unset, tier 2
  goes from *attempted, returns null, books a miss* to *skipped, books nothing*. No outbound call
  changes — `crawl4aiFetch` already returned `null` without touching the network — so fetch results
  are identical. What changes is the stats and the log line, which is the defect being fixed.
- **README restructured around a minimal-config path.** Prerequisites is now tiered
  (required / strongly recommended / optional), with each optional service naming the capability it
  unlocks and the variable that turns it on, plus a SearXNG-only Quick Start stating plainly what
  does and does not work in that configuration.

## [3.19.1] - 2026-09-03

Seventeen advisories (9 high) cleared from the production dependency tree, and the CI gate that reported `found 0 vulnerabilities` the entire time they were shipping (build `searxng-mcp-audit-gate-2026-09`, vikunja#633). The versions are the smaller half. The `audit` job ran `npm install --package-lock-only` and audited *that* — which re-resolves every dependency from the semver ranges in `package.json`, answering "what would a fresh install get today" about a tree that ships nowhere. The image is built from `pnpm-lock.yaml`, which pins. So CI read undici 7.29.0 and passed green while the deployed container ran **7.28.0 with four highs**. No `--audit-level` value could have caught that: the threshold picks which findings fail, not which tree is read. Versions drift again in weeks; the gate reading the shipped lockfile is what stops the next drift shipping silently.

### Security
- **All 17 advisories cleared, collapsing to five packages.** Two were lockfile-stale only — `undici` 7.28.0 → **7.29.0** (1 high, 4 moderate: response desynchronization via the retry interceptor, two cross-user cache-directive disclosures, CRLF injection via a blob-like body `type`, cookie attribute injection) and `fast-xml-parser` 5.10.0 → **5.11.1** (1 high). Their caret ranges already admitted the fixed versions, so nothing in the manifest was wrong; `pnpm install` simply will not move a lock entry whose range is already satisfied, and only `pnpm update` does. That distinction is the whole of why these two rotted in place. `pnpm update` also raised the declared floors to `^7.29.0` and `^5.11.1`, so a fresh resolve can no longer land back on the vulnerable version. **Deliberately stayed in undici 7.x** — 8.10.1 is a breaking major outside the declared range, and 7.29.0 clears all five advisories, so 8.x is its own decision with its own testing burden.
- **Three stale override floors raised** — `fast-uri` `>=3.1.2` → `>=4.1.3` (6 high, resolves 4.1.4), `ip-address` `>=10.1.1` → `>=10.3.1` (1 high, 2 moderate, resolves 10.7.0), `qs` `>=6.15.2` → `>=6.16.0` (2 moderate, resolves 6.16.0). All three are transitive under `@modelcontextprotocol/sdk` (`sdk>ajv>fast-uri`, `sdk>express-rate-limit>ip-address`, `sdk>express>qs`), and overriding a transitive past its parent's expected range was the one real risk here; resolution is clean at 329 packages with no conflict. **`fast-uri` is the instructive one:** its floor was written for a 3.x advisory, and the package has since moved into 4.x — where the vulnerable range `[4.0.0, 4.1.3)` lives. An unbounded `>=` floor tracks latest, and latest drifted straight back into a *new* vulnerability. A floor is not protection; the gate is, and the gate was blind. Same mechanism as #207 → #631, and the new floors are unbounded too — they will rot the same way, and only the gate will catch it.
- undici is not a dormant transitive but **live code in the request path** — `ProxyAgent` in `src/tiers/raw.ts`, `Agent` in `src/ssrf-guard.ts`, `Dispatcher` in `src/fetch-utils.ts`, and the v3.19.0 solver replay. Several of the cleared advisories concern cache-directive and cookie handling on exactly that layer. The bump was therefore exercised against a real fetch rather than assumed, with the SSRF guard's rejection of a private target as the negative control.

### Changed
- **The `audit` job reads `pnpm-lock.yaml`** — the `npm install --package-lock-only` + `npm audit` pair is replaced by a single `pnpm audit --prod`. The npm detour existed because npmjs.org returned 410 for the endpoints `pnpm audit` used (SXNG-15 / vikunja#145); **that premise is dead**, so the workaround is deleted rather than worked around. The job needs no install step — audit reads the lockfile directly — and the lockfile is kept honest by the `test` job's existing `pnpm install --frozen-lockfile`.
- **`--audit-level` dropped entirely rather than lowered.** pnpm's default is `low`, so removing the flag is the *strictest* setting, not the absence of one; the fixed tree is clean there. The old relaxation's written rationale named GHSA-frvp-7c67-39w9 (resolved — `@hono/node-server` 2.1.1 shipped in v3.19.0) and pointed at vikunja#218, closed 2026-09-02: a live control whose justification names a fixed CVE and a closed ticket is worse than no comment. If an advisory ever lands with no fix in range, the documented response is a narrow, dated, ticket-referenced `--ignore <CVE>` for that one advisory — not a threshold raise. A gate tuned to pass is the bug being fixed. `--ignore-registry-errors` is deliberately absent for the same reason: a registry outage should be visible, not silently green.
- The gate was verified in **both** directions, since a green run on the fix branch is the same signal the broken gate was already emitting. A throwaway branch pairing the new `ci.yml` with the pre-fix lockfile made the job fail with `17 vulnerabilities found` / exit 1, while its other three jobs stayed green — isolating the failure to the audit job and to the lockfile.

### Removed
- **The committed-looking `package-lock.json`** — six weeks stale, built by nothing, already gitignored and untracked. It made a local `npm audit` report a *third* answer, distinct from either real tree, and cost a wrong "CI is failing" reading during triage of this very ticket.

### Known limitations
- The gate covers the **production** tree only (`--prod`), which is scope parity with the `npm audit --omit=dev` it replaces — so this is not a regression, but devDependency advisories are gated by nothing. `pnpm audit --dev` currently exits 1 with two `vite` advisories (1 high, both Windows-specific, under `vitest`). Tracked as vikunja#634. For the record this release incidentally cleared 4 of the 6 dev-tree advisories that preceded it, via `nanoid` and `postcss`.


## [3.19.0] - 2026-09-02

A challenge-solving fetch tier backed by Byparr, fired **only when a Cloudflare-style challenge is actually detected** (build `searxng-mcp-solver-tier-2026-09`, vikunja#416). The tier is the headline, but the defect found while scoping it is the part that was already costing something: `runTier` books any non-null `TierResult` as a hit, with no content validation beyond truthiness. `rawFetch` throws on `!res.ok`, so a 403/503 challenge was already an error — but an interstitial served with **HTTP 200**, routine for Managed Challenge and Turnstile, passed `res.ok`, was Readability-extracted, booked as a tier success, cached for `FETCH_CACHE_TTL_SECONDS` (**259200 on the deployed container — three days**), and written to domain-db as evidence that the tier works on that domain, which then fed tier-skip decisions. Detection ships first and stands alone; the solver is built on top of it.

### Added
- **Challenge detection (`src/challenge.ts`)** — identifies a challenge from status and headers (403/503 from a Cloudflare edge; status alone is not sufficient, since honest 403s are common) or from interstitial markers in the body. A detected challenge is a **miss** carrying the distinct reason `challenge_detected` rather than the generic `empty_result` — the whole gate depends on that reason being distinguishable. Wired into tier1, tier2 and tier3: the plan named only the raw fetch and the tier2 Readability path, but tier1 runs first and reaches the origin through the same kind of external fetcher, so leaving it out would have left the identical defect live on the most-used path. The check sits at the tier boundary because `crawl4aiFetch` swallows every throw and would have erased the signal. The `Just a moment` marker is scoped to the `<title>` element: as a bare substring it is ordinary English prose, and over-matching — turning honest pages into misses — is a worse failure than the bug being fixed. A negative control asserts exactly that at both the detector and tier layers, and goes red if the marker is ever loosened.
- **Challenge-solving tier (`src/tiers/solver.ts`)** — built against the FlareSolverr `POST /v1` contract, which Byparr implements, so adding FlareSolverr later is configuration rather than code. Byparr is the deployed solver because it ships fortnightly while FlareSolverr's last release is 2026-05-26 and its browser-and-wait approach is documented as failing on Turnstile and Managed Challenge. Inert unless both `SOLVER_ENABLED` and `SOLVER_URL` are set, mirroring `WAYBACK_ENABLED`. Configured by `SOLVER_URL`, `SOLVER_ENABLED`, `SOLVER_MAX_TIMEOUT_MS` (default 60000).
- **Detection-gated dispatch** — the solver runs only when a tier reported `challenge_detected` for the URL *in the current request*, never on an unchallenged one. searxng-mcp already runs two browser-rendering tiers ahead of it, so solving unconditionally would re-render pages that were never challenged at seconds of latency and hundreds of MB each — measured on a production host at 523 MiB peak for one solve, 810 MiB for three concurrent. The gate reads a plain local in `fetchPage`, so it is request-scoped by construction, and a test asserts a challenge in one request cannot arm the gate in the next. Dispatched after the tier3 cascade fails and before `tier4_wayback`, following the `tier4_wayback`/`github` precedent of a `TierName` with **no `TierSlot`** — which keeps it out of `computeTierSkips` and the `tier_skip` domain config entirely.

### Security
- **SSRF guard on the solver replay** — the solver fetches on our behalf and reports where it landed, so `solution.url` is a fresh address no guard has seen. It is validated with `assertPublicUrl` + `assertResolvedPublic` before the replay, whether or not the host changed. Solver-returned cookies are scoped to the solved host and never forwarded to another origin, and cookie and User-Agent values carrying control characters or cookie-pair separators are **refused rather than escaped** — the destination header does no escaping of its own. The replay goes through the existing bounded reader rather than returning `solution.response`, which would bypass the size bound, the content-type routing and the extraction path; it therefore re-runs detection, so a "solved" page that is still an interstitial is a miss rather than a cache write.
- **`adblock-proxy` now validates resolved addresses, not hostname strings** (audit finding, MEDIUM, SSRF-10). When `ADBLOCK_PROXY_URL` is set — it is, on the deployed container — `rawFetch` hands undici a `ProxyAgent`, so `safeFetch` never installs `ssrfGuardedDispatcher` and the in-process connect-time DNS check never runs for *any* proxied fetch. The TCP connection is made in the proxy, which regex-matched the literal CONNECT hostname and then called `net.connect(port, host)`, re-resolving with no rebinding protection. Fixed at the delegate rather than by bypassing the proxy for the replay, so it covers every `rawFetch` caller — tier3, wayback and the metadata side-channel — not only the caller this release adds. Reading the file surfaced a second gap: **the plain-HTTP proxy path had no address check at all**, the blocklist having only ever been applied to CONNECT. Both paths now resolve first and connect to the *validated address* rather than re-resolving the name, which removes the rebinding window instead of narrowing it. The old regex list was also weaker than `src/ssrf-guard.ts` — it missed `169.254.0.0/16` (cloud metadata) and `100.64.0.0/10` (CGNAT). **This fix requires the `adblock-proxy` image to be rebuilt; it is inert in a deployment still running the old image.**
- **Dependency floors raised** (vikunja#631) — `hono` to `>=4.12.34` and `@hono/node-server` to `>=2.0.10`, closing five advisories carried by the deployed container. None was reachable: searxng-mcp never imports hono, and every advisory needs a hono construct this server does not instantiate. Raised because five findings resurface in every audit and Renovate pass and cost triage each round. Note these are unbounded `>=` ranges, so they float rather than pin — `>=1.19.13` is how 2.0.8 came to be installed.

### Changed
- **`SCHEMA_VERSION` 5 → 6** for the new `solver` slot in `tier_stats_30d`. Records rebuild fresh rather than migrating, as with every bump before it — a record cannot claim a 30-day window it never measured. The reset is accepted: the v5 window only began 2026-08-19, so little is discarded.
- **The tier-slot roster lives in one place.** `domain-stats.ts` and `domain-snapshot.ts` each kept their own copy of the same closed set, and neither array is exhaustiveness-checked against the union it is typed with — so a slot added to the record but missed in one of them would have been silently dropped from aggregation or silently rejected by the snapshot restore guard. Both now consume `TIER_SLOT_KEYS` from `domain-db.ts`.

### Fixed
- **The release workflow is idempotent** (vikunja#424) — `gh release create` is not, and `create-github-release` had no "does this tag already have a release?" guard. It and `publish-npm` both `needs: build`, so when npm publish failed and the run was re-run with "re-run all jobs", the release job executed a second time and created a duplicate release object; that is how v3.9.0 and v3.12.0 each ended up with an orphaned draft alongside the real release. It now checks for an existing release and uploads the assets with `--clobber` instead, so a re-run converges.

## [3.18.0] - 2026-08-19

Bearer auth on the HTTP transport, and the container image that made it necessary (build `searxng-mcp-containerize-2026-08`, vikunja#321). The transport authenticated nothing, which was survivable only because it binds `127.0.0.1` by default — the launcher comment said as much. Containerising forces a `0.0.0.0` bind so the service resolves by container name, deleting the only control protecting an arbitrary-URL `fetch_url` and a destructive `clear_cache`. So the auth ships in the same release as the Dockerfile, not after it.

### Added
- **Optional bearer auth on the HTTP transport** — `SEARXNG_MCP_AUTH_TOKEN`. When set, every request except `GET /health` must carry `Authorization: Bearer <token>` or receive `401` with `WWW-Authenticate: Bearer`; the response is identical for a missing, malformed and wrong credential, and never echoes what was presented. Tokens are compared as SHA-256 digests, so the check is constant-time and total for any input — a raw `timingSafeEqual` throws on a length mismatch, which would have turned a wrong-length token into a 500. Unset (the default) disables the check entirely, so stdio users and existing loopback-bound deployments are unaffected. The gate sits ahead of session routing, so an unauthenticated caller can neither create a session nor drive one whose ID it has learned. `GET /health` is exempt by design: it is the container healthcheck and returns no secrets.
- **Startup guard for the misconfiguration this exists to prevent** — binding a non-loopback address with no token now logs a loud warning naming the two tools that make it dangerous (`fetch_url` is an arbitrary-URL fetch primitive; `clear_cache` is destructive). A token shorter than 32 characters also warns. This replaces the previous unconditional "no built-in auth" warning on any non-`127.0.0.1` bind, which is no longer true when a token is set.
- **`Dockerfile` + `.dockerignore`** — multi-stage `node:22-alpine` (pinned by index digest), pnpm with `--frozen-lockfile` in both the build and prod-deps stages, runtime as uid 1000 with production dependencies only, and a `HEALTHCHECK` against `/health`. The image defaults to `SEARXNG_MCP_TRANSPORT=http` and `SEARXNG_MCP_HOST=0.0.0.0`, because that is the only configuration in which a container is useful — which is precisely why it warns when no token is set.
- **CI `docker` job** — builds the image and smoke-tests the deployed contract on every PR: `/health` answers without credentials, `/mcp` returns 401 unauthenticated and with a wrong token, 200 with the right one, and the runtime uid is 1000. The compose examples rotted because nothing exercised them; this stops the Dockerfile going the same way.

### Changed
- `AGENTS.md` described `cache.ts` as a "WATCH/MULTI/EXEC atomic update". 3.17.0 replaced that with a Lua compare-and-set — the line was describing the bug that release fixed.

## [3.17.0] - 2026-08-19

Domain-DB write loss + the correctness defects it was masking (build `searxng-mcp-domain-db-writeloss-2026-08`, vikunja#415). Root cause: `cacheAtomicUpdate` implemented optimistic locking with `WATCH`/`MULTI`/`EXEC`, but `getValkey()` returns a module-level singleton connection and `WATCH` is connection-scoped. Concurrent callers interleaved as `WATCH,WATCH,GET,GET,EXEC,EXEC`; both reads saw the same base document and the first `EXEC` cleared the connection's entire watch set, so the second committed unconditionally over stale data. `results !== null` read as a successful commit, so the retry loop never fired and the losing write disappeared with no error. Measured on a real Valkey against the pre-fix code: **50 concurrent writers to one key landed 1 attempt.** In production this left 553 of 572 tracked domains holding only `seen_in_search`, `capabilities.metadata_fetch` populated on **0 of 572** records, and data-driven tier routing — the feature the DB exists to feed — fired exactly once in its lifetime.

### Fixed
- **Domain-DB writes are no longer silently discarded (the core fix)** — `cacheAtomicUpdate` now commits through a Lua compare-and-set: the comparison and the write happen inside one atomic server-side execution, so no amount of connection sharing can produce a stale commit. Paired with an in-process per-key queue, which removes contention between this process's own fire-and-forget writers so the CAS only arbitrates genuinely concurrent (cross-process) writes. The two are complementary — an earlier revision replaced a per-hostname queue *with* `WATCH` on the reasoning that the queue was single-process only; the reasoning was right and the conclusion was wrong. Retry exhaustion is now reachable, so it increments a counter and logs rather than being silently impossible.
- **JSON-LD detection reported false universally** — presence was derived from `postExtract()`'s `source === "json_ld"`, which is only true when JSON-LD supplied the page *body*, additionally requiring a 300+ character `articleBody`. Sites overwhelmingly publish headline and metadata without a body, so `json_ld_article` recorded 0 present across 111 sampled pages while `og:title` — checked directly against the HTML — read 40% on the same sample; `shouldSkipJsonLdPostExtract` then latched those domains off after five samples, making the false negative self-sustaining. `scanJsonLd` now reports presence and extractability as separate facts, and additionally matches Article subtypes (`ScholarlyArticle`, `OpinionNewsArticle`, `LiveBlogPosting`, …) and fully-qualified `https://schema.org/…` `@type` URLs that a bare-name comparison missed.
- **`tier_stats_30d` was not a 30-day window** — the reset fired only on the *next write for that domain*, so a domain fetched once and never revisited kept reporting until the 90-day record TTL (grep.app's `0/10` was 26 days stale and still topping the failing-domains list). `currentWindowStat` applies the cutoff at read time and is shared by `routing.ts` and `domain-stats.ts`, so tier-skip decisions and reporting cannot disagree. `dump-domain` now distinguishes "window expired" from "no data" rather than showing both as the latter.

### Added
- **Content-type fast path** — tier1's 0/27 lifetime record was a routing gap, not a Firecrawl fault: JSON and CDN endpoints (`registry.npmjs.org`, `api.osv.dev`, `cdn.jsdelivr.net`, …) were asked for markdown, returned empty, and were booked as `empty_result`. A fail-open `HEAD` probe now routes `application/json`, `*+json`, XML, YAML, TOML, CSV and `text/plain` straight to tier3. `rawFetch` renders structured bodies as fenced blocks (JSON re-indented) instead of running Readability over them, however tier3 was reached. `application/xhtml+xml` is excluded, and HTML that a server mislabels as `text/plain` is still parsed as markup.
- **Real-Valkey concurrency tests** (`tests/integration/`, gated on `VALKEY_TEST_URL`, skipped when unset) asserting no lost updates at N=50 and that the CAS rejects a stale commit. These exist because the unit-level equivalent could not have caught this: the previous "serializes concurrent writes for the same hostname (no read-modify-write race)" test stubbed `cacheAtomicUpdate` out with a synchronous in-process closure, so it asserted the contract while the implementation was what failed. It has been retitled to what it actually covers.

### Changed
- **`SCHEMA_VERSION` 4 → 5.** Existing tier stats are discarded rather than migrated: they are a biased sample of whichever writer happened to win each race, and they drive tier-skip decisions. Records rebuild fresh on next write, as with the 1→2, 2→3 and 3→4 bumps.
- **Removed `capabilities.llms_txt`**, which had no writer and no reader anywhere in `src/` in any schema version. `llms_full_txt` is the probe that actually runs and feeds `preferred_strategy`.

## [3.16.0] - 2026-07-23

Cache-resilience + observability hardening (build `searxng-cache-resilience-2026-07`, vikunja#143). Root cause: the Valkey cache client had no command timeout and `cacheGet()` is the first `await` in every search, so a CPU-spiked dragonfly made searches hang until the MCP host's 300s idle-abort — with nothing logged. This is now a single long-lived PM2 HTTP process serving all agents, so an unhandled fault or a session leak takes searxng down for everyone silently.

### Fixed
- **Valkey cache client can no longer hang a search (the core fix)** — `getValkey()` now sets `commandTimeout` (2500 ms), `connectTimeout` (3000 ms), and `maxRetriesPerRequest` (2). A stalled/CPU-spiked cache backend now rejects the command instead of hanging forever; the existing fail-soft catches degrade the rejection to a cache miss (serve live), never throwing out of `searxSearch`. Tunable via `CACHE_COMMAND_TIMEOUT_MS` / `CACHE_CONNECT_TIMEOUT_MS` / `CACHE_MAX_RETRIES_PER_REQUEST` (invalid/non-positive values fall back to the defaults rather than becoming a NaN that would disable the timeout).
- **HTTP transport session leak bounded** — sessions were removed only on `transport.onclose`, which an agent killed mid-turn never fires, leaking the transport + its MCP server on the long-lived process. Added an idle-session sweep (`HTTP_SESSION_IDLE_TIMEOUT_MS`, default 10 min) plus an LRU hard-cap backstop (`HTTP_MAX_SESSIONS`, default 256). Sessions with an in-flight request are exempt from both, so a single long-running call (e.g. a large `crawl_site`) is never closed mid-request; the in-flight count is released even on abrupt disconnect, so a genuinely leaked session still becomes evictable. Evictions are logged. (Audit LOW.)

### Added
- **The cache path now logs.** `src/cache.ts` was entirely silent (zero `console.*`; OTel/NATS sinks unset on the running process). Cache connect failures, client errors, unavailable, and per-command errors now emit a throttled `[searxng-mcp]` stderr line (deduped to one per interval per key so a sustained outage leaves a periodic breadcrumb, not a flood). stderr is the only telemetry sink wired on the running PM2 process.
- **Process crash handlers** (`src/index.ts`) — `uncaughtException` logs then exits 1 (clean PM2 restart); `unhandledRejection` logs and continues. Previously a fault anywhere took searxng down for all agents with nothing logged (the 2026-07-16 crash-loop left 10 core dumps and zero log lines).
- **`GET /health` endpoint** — pings Valkey through the new bounded command timeout (so it can never itself hang) and returns `200 {status:"ok",cache:"up"}` or `503 {status:"degraded",cache:"degraded"}`, plus the live session count. Gives sysadmin monitoring a way to detect a degraded cache from the MCP side.
- **NATS username/password auth** (`src/events.ts`) — `initEvents()` now accepts `NATS_USER`/`NATS_PASSWORD` (`opts.user`/`opts.pass`) in addition to the existing `NATS_CREDS` JWT file (creds wins if both set). A NATS server that authenticates by username and password, with no `.creds` file, could never accept these events before this — the reason NATS telemetry never fired.
- **Graceful-degradation warnings** — the reranker fallback (`src/reranker.ts`) and the ollama/LLM expand + summarize fallbacks (`src/ollama.ts`) now emit one throttled stderr line each when they silently degrade quality, so "why did ranking/summarize get worse" is answerable.

### Changed
- **Version is single-sourced** from `package.json` via the new `src/version.ts` (read at runtime). The `McpServer` version, OTel tracer/meter version, and outbound `USER_AGENT` were independently hardcoded to `3.10.0` / `3.5.0` / `3.7.0` and had drifted from `package.json`; they now all track the real version.
- Removed ~285 MB of orphaned `core.*` crash dumps from the repo root (gitignored, untracked; from the 2026-07-16 crash-loop). The new crash handlers now yield a log line instead of a binary dump if crashes recur.

## [3.15.1] - 2026-07-16

### Security
- **Bounded reads in the Firecrawl/Crawl4AI tiers (SXNG-23)** — `src/tiers/firecrawl.ts` and `src/tiers/crawl4ai.ts` now read responses via `readBoundedText` (2 MB cap) before `JSON.parse` instead of unbounded `res.json()`, matching the tier-3 / robots / llms / sitemap / Reddit fetches. Follow-up to the SXNG-21 audit LOW finding (the Reddit case was fixed in 3.15.0); consistency/defense-in-depth against an unexpectedly large response from those internal services.

## [3.15.0] - 2026-07-16

Feature bundle from a 2026-07-16 competitive review (mcp-searxng, Perplexica, SurfSense, Jina Reader, Tavily/Exa MCP). All additive — no breaking tool-schema changes. Plane: SXNG-21.

### Added
- **`fetch_url` CSS selector controls** — new optional `target_selector` (scope extraction to a matched element) and `wait_for_selector` (wait for a selector before extracting, for JS-rendered pages). Threaded to the tiers that honor them: Firecrawl (`includeTags` + a `wait` action), Crawl4AI (`css_selector` + `wait_for`), and the raw-HTTP tier applies `target_selector` client-side via jsdom before Readability. Selector fields are attached to Firecrawl/Crawl4AI requests only when supplied, so default fetches are byte-identical to before; a selector matching nothing falls back to full-page extraction rather than erroring.
- **`fetch_url` token budget** — new optional `max_tokens` replaces the fixed 8000-char cutoff (chars ≈ tokens × 4). Omitting it preserves the ~2000-token / 8000-char default; larger budgets raise the internal fetch/store size up to a 40000-char ceiling.
- **Native SearXNG answers/infoboxes surfaced** — `search`/`search_and_fetch`/`search_and_summarize` now read the `answers`, `infoboxes`, `corrections`, and `suggestions` fields SearXNG already returns (previously discarded) and render them above the ranked list. The `search` tool also returns them as MCP **structured output** (`structuredContent`) so callers can check for a direct answer without parsing prose. Surfaced alongside full results (no short-circuit) for v1.
- **`engines` and `site` search params** — all three search tools take an optional comma-separated `engines` (forwarded to SearXNG's `engines`) and `site` (single domain or array, applied as a best-effort `site:` query operator). The result cache discriminates on both.
- **YouTube transcript fast path** (`src/youtube.ts`) — for `youtube.com`/`youtu.be` video URLs, pulls captions via the watch page's `captionTracks` → timedtext endpoint and returns the transcript. Kill switch `YOUTUBE_TRANSCRIPT_ENABLED` (default on).
- **Reddit fast path** (`src/reddit.ts`) — for Reddit thread URLs, fetches the public `.json` view and returns the post plus top comments in the standard `{title, url, text}` shape; falls through on 429. Kill switch `REDDIT_FASTPATH_ENABLED` (default on).
- **New env vars:** `YOUTUBE_TRANSCRIPT_ENABLED`, `REDDIT_FASTPATH_ENABLED`, `YOUTUBE_IGNORE_ROBOTS`, `REDDIT_IGNORE_ROBOTS` (all default off for the `*_IGNORE_ROBOTS` pair; see Security).

### Security
- **DNS-rebinding / TOCTOU-safe SSRF guard (SXNG-21)** — the existing `assertPublicUrl` string check blocked private IP *literals* but a public hostname resolving to a private address (DNS rebinding) slipped past it, and pre-resolve-then-fetch has a TOCTOU gap. New `src/ssrf-guard.ts` adds `isPrivateOrReservedAddress` (RFC1918, loopback, link-local/IMDS `169.254`, CGNAT `100.64/10`, IPv6 ULA/link-local, IPv4-mapped, multicast/reserved) and a shared undici dispatcher whose connect-time `lookup` validates the *resolved* address — the exact one the socket connects to, re-checked on every redirect hop. All outbound fetches to caller-influenced or discovered URLs now route through `safeFetch` (string guard + DNS-validating dispatcher): the raw-HTTP tier, robots.txt / llms.txt / Wayback CDX / sitemap probes, the BFS crawl link-fetch (previously unguarded), and the GitHub fast path (protecting `GITHUB_TOKEN` from a poisoned resolution). Configured internal services (Firecrawl, Crawl4AI, SearXNG, Ollama, Reranker) are intentionally not guarded.
- **Fast paths respect robots.txt by default** — the YouTube transcript (under YouTube's robots-disallowed `/api/`) and Reddit (`Disallow: /` for all crawlers) fast paths are gated on the site's robots.txt. Operators can opt into direct fetching on their own instance via `YOUTUBE_IGNORE_ROBOTS` / `REDDIT_IGNORE_ROBOTS` (default off); when off, both fall through to the normal cascade.
- **Pre-resolve guard for tier1/tier2 (audit HIGH)** — Firecrawl (tier1) and Crawl4AI (tier2), the tiers tried *first*, resolve and fetch the target URL themselves, so the connect-time dispatcher can't cover them; only the string-level `assertPublicUrl` ran before handoff, leaving DNS rebinding open on the common path. `fetchPage` and `crawlSite` now `assertResolvedPublic(url)` — resolving the hostname and rejecting any private/reserved result — immediately before the external-fetcher dispatch. Narrower TOCTOU window than the connect-time guard (the service re-resolves), but closes the common stable-rebind case.
- **Reddit `.json` bounded read (audit LOW)** — the Reddit fast path now reads the response via `readBoundedText` (2 MB cap) before `JSON.parse` instead of unbounded `res.json()`. (The pre-existing Firecrawl/Crawl4AI `res.json()` sites are tracked as a follow-up.)
- **IP classifier + validation hardening (audit INFO)** — `isPrivateOrReservedAddress` now also flags RFC 5737 documentation ranges (`192.0.2/24`, `198.51.100/24`, `203.0.113/24`) and the deprecated 6to4 relay (`192.88.99/24`); `target_selector`/`wait_for_selector` are capped at 500 chars; added regression tests asserting alternate IPv4 literal encodings (hex/decimal/octal) are still rejected. `SsrfBlockedError` no longer includes the resolved internal IP in its message (topology non-disclosure).

### Notes
- The YouTube timedtext and Reddit `.json` endpoints are unofficial/undocumented — best-effort, no SLA; both may break on upstream changes (hence the kill switches).
- YouTube/Reddit fast paths record OTel hit/miss counters (`tier: "youtube"|"reddit"`) like the Kiwix/Hister fast paths; they intentionally do **not** add a domain-db `tier_stats_30d` slot (which would force a schema bump), consistent with the sibling fast paths.
- After merge, the per-agent searxng-mcp processes need restarting to pick up the new version — sysadmin step, same as past releases.

## [3.14.1] - 2026-07-16

### Fixed
- **HTTP transport rejected every concurrent client but the first (SXNG-14)** — the process created a single `StreamableHTTPServerTransport` and reused it for every request; only the first client's `initialize` succeeded, every later client got `HTTP 400 "Server already initialized"`. This broke the shared HTTP service (port 8504) for every agent but whichever connected first, blocking the stdio→HTTP cutover across all six agent manifests. New `src/http-transport.ts` routes each request by the `Mcp-Session-Id` header, creating a new transport (and MCP server) per session per the SDK's documented stateful multi-session pattern.

## [3.14.0] - 2026-07-12

### Added
- **`domain_stats` MCP tool** — the domain capability database was previously reachable only via the `dump-domain` CLI (one host at a time). A new read-only `domain_stats` tool exposes it to agents: with `hostname`, one domain's per-tier success rates and capability flags; without, an aggregate across all tracked domains (per-tier success, worst failing domains, seen-but-never-fetched count). Registered via `server.registerTool` with an `outputSchema`, so it returns MCP **structured output** (`structuredContent`) that agents can threshold/compare without parsing prose, alongside the human-readable text block. Read-only, instrumented, and off the fetch/search hot path (bounded, capped, cursor-based `SCAN` with a `truncated` flag).
- **Durable domain-db snapshots + restore** — the domain-db lives only in Valkey under a 90-day TTL and 30-day rolling windows, so a flush or TTL expiry erased capability learning that is expensive to re-acquire. New standalone `domain-db-maintenance` job (`pnpm domain-db-maintenance`) writes a dated JSON snapshot of all `domain:*` records (with count-based retention) and, when `OTEL_EXPORTER_OTLP_ENDPOINT` is set, emits domain-db aggregates as OTel gauges (`searxng_domains_tracked`, `searxng_domains_failing`, `searxng_domain_tier_success_ratio{tier}`) — force-flushed before exit so a short-lived run still exports. New `restore-domain-db` CLI (`pnpm restore-domain-db`) re-seeds the domain-db from the newest snapshot after a flush, restoring only missing or strictly-staler keys (compares `last_fetch`, never clobbers a fresher-or-equal live record). Run maintenance on a schedule (cron / PM2 cron-restart) — **not** as an in-process timer, since searxng-mcp runs as several concurrent per-agent stdio children.
- **New env vars:** `DOMAIN_DB_SNAPSHOT_DIR` (default `./domain-db-snapshots`; set to a durable path in deployment) and `DOMAIN_DB_SNAPSHOT_RETENTION` (default `14`).
- **github fast-path domain-db telemetry (SXNG-10)** — GitHub fast-path fetches (`raw.githubusercontent.com` / `api.github.com` / `github.com` README) previously bypassed `runTier()` and recorded no tier stats, so any aggregate under-counted them (this blind spot is what let `raw.githubusercontent.com` sit at 28 attempts / 0 successes invisibly). The dispatch is now routed through `runTier()` with a dedicated `github` slot in `tier_stats_30d`; `dump-domain` prints it alongside tier1-4. Bumps `DomainRecord.schema_version` 3→4 — existing v3 records are treated as stale and rebuilt fresh on next write, same migration approach as the 1→2 and 2→3 bumps.

### Changed
- **Domain-record tier-stats formatter extracted and shared** — the tier-stats rendering used by `dump-domain` now lives in `src/domain-stats.ts` (`formatDomainRecord`) and is reused by the `domain_stats` tool, so the CLI and the tool present identical output. Coverage floor ratcheted to the new measured baseline (lines 74 / statements 72 / functions 74 / branches 65).

### Security
- **Snapshot writes are atomic (FW-01)** — `writeSnapshot` writes to a `.tmp` sibling and renames into place, so a crash mid-write cannot leave a truncated newest snapshot that `loadLatestSnapshot` would reject (breaking restore). Pre-audit baseline fix.
- **Restore-path structural validation (LOW-1)** — `applyRestore` now structurally validates each snapshot record (schema, `domain`, `first_seen`/`last_fetch` strings, a numeric `tier_stats_30d` block for all five slots) before re-seeding it into Valkey. The restore path is the one place external file contents flow back into the live domain-db (where `tier_stats_30d` drives tier-skip routing and `domain_stats` rendering), so a crafted snapshot can no longer inject malformed records that skew routing or crash `domain_stats`. From the security audit; trust-gated (operator-owned snapshot dir) but cheap to close. Snapshot-dir permissions (`0700`) are a deploy-time note for the sysadmin sub-handoff.

### Docs
- **Hister compose documentation (closes SXNG-6)** — `docker-compose.full.yml` gains an optional-service comment block for Hister and `HISTER_URL`/`HISTER_TOKEN` in the MCP-client env block; `docker-compose.example.yml`'s env block gains the same two lines. Hister is a separate deployable (not shipped in the compose), so this documents pointing searxng-mcp at it. README documents the new `domain_stats` tool and a "Domain-db persistence" section.

## [3.13.0] - 2026-07-11

### Added
- **Test coverage tooling** — `@vitest/coverage-v8` wired into `vitest.config.ts` (`pnpm coverage`), with a threshold floor set from the measured post-coverage baseline (70% statements, 63% branches, 73% functions, 72% lines). CI runs it on the Node 22 leg.
- **Test coverage for previously-untested files** — `src/tiers/github.ts`, `src/hister.ts`, `src/cli/dump-domain.ts`, and `src/config.ts` had zero test coverage; all four now have dedicated suites (35 new tests, on top of the 22 added for the GitHub routing fix above). `src/cli/dump-domain.ts`'s top-level CLI invocation is now guarded behind an `import.meta.url` entrypoint check so `main()` can be imported and unit-tested without triggering `process.exit`.
- **tier4 (wayback) domain-db telemetry** — `tier_stats_30d` now tracks a `tier4` slot (`attempts`/`ok`/`fail`/`last_fail_reason`/`window_start_ms`, same shape as tier1-3), recorded via the existing `runTier` instrumentation path when `WAYBACK_ENABLED=true`. Previously wayback hits weren't recorded anywhere in the domain-db, so a domain served entirely via wayback showed 0% success across all tracked tiers. `dump-domain` prints the tier4 summary alongside tier1-3. Bumps `DomainRecord.schema_version` 2->3 — existing cached records are treated as stale and rebuilt fresh on next write, same migration approach as the 1->2 bump.
- **Metadata side-channel fetch now tracked** — `fetchRawHtmlForMetadata` (used for JSON-LD/og:title sampling) success/failure is recorded under `capabilities.metadata_fetch`, separate from `tier_stats_30d` since it's a different concern (metadata sampling, not full-content delivery). Answers "is this domain reachable at all" without cross-referencing tier stats and post-extract sampling separately.
- **`search` tool now records domain appearances** — the domain-db previously only saw traffic from `fetch_url`/`crawl_site`/`search_and_fetch`/`search_and_summarize`; the plain `search` tool never touched it (`handleSearch` never calls `fetchPage`). `searxSearch()` now fires a lightweight, deduplicated-by-domain, fire-and-forget `capabilities.seen_in_search` write (count + last-seen timestamp) on every return path, including cache hits. No fetch is performed and the write is never awaited on the response path.

### Fixed
- **GitHub fast path now handles `raw.githubusercontent.com` and `api.github.com` directly** — previously the fast path only matched `hostname === "github.com"`, so a direct raw-file or API URL fell through to the generic tier1-3 HTML-scraping cascade and failed 100% of the time (Firecrawl/Crawl4AI can't usefully render a raw text file or bare JSON response). These were the two highest-volume, 100%-failure domains in a month of tracked usage (`raw.githubusercontent.com`: 28 attempts/0 successes, `api.github.com`: 6/0). `githubFetch` now dispatches on hostname: raw URLs are fetched as-is, `api.github.com` responses are decoded (base64 `content` fields) or pretty-printed as JSON, and `github.com/*/blob/*` still rewrites to a raw-content fetch as before.

### Security
- **Dependency audit clean** — bumped `undici` to `7.28.0` (patches `GHSA-35p6-xmwp-9g52`, `GHSA-g8m3-5g58-fq7m`, `GHSA-p88m-4jfj-68fv`, `GHSA-pr7r-676h-xcf6`, `GHSA-wgpf-jwqj-8h8p`) and the `@opentelemetry/sdk-node`/`exporter-metrics-otlp-http`/`exporter-trace-otlp-http` trio to `0.220.0` (pulls in `@opentelemetry/core@2.9.0`, `@grpc/grpc-js`, and `protobufjs` patched versions). `pnpm audit --prod` clean: 0 findings (was 17: 7 high, 8 moderate, 2 low).
- **F-01: cleartext LLM credential warning** — `llmChat()` now emits a one-time `console.error` when `LLM_API_KEY` is set alongside a plain-`http://` `LLM_BASE_URL`, since the bearer token would transmit in cleartext. Not a merge blocker (many `LLM_BASE_URL` deployments are on a trusted internal network) — a deliberate, visible warning rather than a hard failure. From PR #15/#16's security audit (Low, deferred to this follow-up pass).
- **`src/tiers/github.ts` SSRF hardening** — the new `raw.githubusercontent.com`/`api.github.com` fetch paths (added above) now set `redirect: "manual"` and reject 3xx responses without echoing the `Location` header (matches the existing pattern in `src/tiers/raw.ts`; SSRF-02/OE-02 from the shared security-patterns knowledge base). `githubFetch()` also gained a defensive `assertPublicUrl()` call at its top, matching `rawFetch`'s SSRF-08 fix — `fetch.ts` already guards before dispatching here, but `githubFetch` is exported so this protects future direct callers. Caught in this build's own pre-audit self-check before handoff to the security agent.

## [3.12.0] - 2026-06-07

### Added
- **Hister fast path** — when `HISTER_URL` and `HISTER_TOKEN` are set, `fetch_url` queries the Hister browsing-history index before invoking the tier cascade. Uses the Hister MCP endpoint (`POST /mcp → tools/call → search`) with a `url:` field filter for exact-URL matching. On a hit, content is served directly and written to the Dragonfly hot cache (24h TTL), skipping Firecrawl/Crawl4AI entirely. Provides access to login-walled and JS-heavy pages already rendered by the browser extension, and avoids re-fetching stable indexed content. Inserted after the Kiwix fast path and before the robots.txt gate. Feature is fully gated — zero overhead when env vars are unset.
- **New env vars:** `HISTER_URL` (Hister instance base URL), `HISTER_TOKEN` (bearer token for MCP endpoint access).

### Security
- Hister `url:` filter value wrapped in quotes to prevent query-injection ambiguity from special characters in URLs (`hister.ts`). Belt-and-suspenders: JSON encoding handles embedded characters and the URL equality check on the response prevents serving wrong-page content regardless.
- Non-timeout errors in `histerFetch` now logged to stderr for ops visibility — auth failures and Hister-down events no longer silently degrade.

## [3.11.0] - 2026-06-05

### Added
- **`crawl_site` tool** — crawls a site and returns a manifest (URL, title, 200-char snippet per page). Full page content is written to the existing fetch cache so follow-up `fetch_url` calls hit the cache at 100%. Three-phase strategy cascade: Firecrawl `/v2/crawl` (JS rendering, async polling) → sitemap-first (robots.txt `Sitemap:` directives + `/sitemap.xml` + `/sitemap_index.xml`, batch-fetched via existing tier cascade) → BFS via JSDOM (opt-in, `CRAWL_BFS_ENABLED=true`). Manifest is cached under `crawl:` keys with configurable TTL (`CRAWL_MANIFEST_TTL_SECONDS`, default 6h).
- **`clear_cache "crawl"` target** — purges `crawl:*` manifest cache keys. `clear_cache "all"` now also clears crawl manifests.
- **New env vars:** `CRAWL_MANIFEST_TTL_SECONDS` (default 21600), `CRAWL_MAX_PAGES_DEFAULT` (default 20), `CRAWL_BFS_ENABLED` (default false), `CRAWL_BFS_MAX_DEPTH` (default 3), `FIRECRAWL_CRAWL_POLL_INTERVAL_MS` (default 2000), `FIRECRAWL_CRAWL_MAX_WAIT_MS` (default 120000).
- **`fast-xml-parser` dependency** — pure-JS XML parser for sitemap parsing (no native bindings).

### Security
- **`crawlSite()` SSRF guard** — `assertPublicUrl(url)` now called at entry before any strategy dispatch; previously the user-supplied URL could reach Firecrawl (delegation SSRF) or robots.txt fetch (process SSRF) without validation.
- **Bounded response reads** — `fetchSitemapXml` and BFS raw HTML re-fetch now use `readBoundedText()` (2MB cap) instead of unbounded `res.text()`.
- **Firecrawl job ID validation** — job ID validated against `/^[a-zA-Z0-9_-]{1,128}$/` before URL path interpolation.
- **`assertPublicUrl` blocklist expanded** — `169.254.0.0/16` (RFC 3927 link-local / AWS IMDS) and `100.64.0.0/10` (RFC 6598 CGNAT) added.

## [3.10.0] - 2026-06-05

### Added
- **HTTP/SSE transport** — set `SEARXNG_MCP_TRANSPORT=http` to run as a shared HTTP server instead of stdio. `SEARXNG_MCP_PORT` (default `3001`) and `SEARXNG_MCP_HOST` (default `127.0.0.1`) control the listen address. Intended for multi-client agent deployments; stdio remains the default for single-client use.
- **`docker/adblock-proxy/`** — new HTTP forward proxy service using `@ghostery/adblocker` (EasyList + EasyPrivacy). Blocks plain-HTTP ad/tracker requests for tiers 2 and 3. HTTPS CONNECT is tunneled without MITM. Configure with `ADBLOCK_PROXY_URL=http://adblock-proxy:8118`. See `docker/adblock-proxy/README.md` for the two-sidecar architecture overview.

### Changed
- **Tier cascade refactored** — `Tier` interface (`src/tiers/types.ts`) with `name`, `slot`, and `fetch()`. `getTiers(url)` in `src/routing.ts` returns `{ active, skipped }` in a single call. `fetch.ts` cascade loop replaced with a clean `for…of` over active tiers. No behavior change.
- **`ADBLOCK_PROXY_URL`** — when set, tier-3 raw Node fetches are routed through an undici `ProxyAgent`; tier-2 Crawl4AI requests include `proxy_config: { server: URL }` in the API request body.
- **HTTP transport session handling** — stateful mode (`sessionIdGenerator: () => crypto.randomUUID()`) to prevent message ID collisions across concurrent clients.

## [3.9.0] - 2026-06-05

### Added
- **Onboarding docs** — `docker-compose.example.yml` (minimal cache-only stack) and `docker-compose.full.yml` (all optional services: Firecrawl, Crawl4AI, Ollama, Reranker, Kiwix, NATS) added for quick setup.
- **`CONTRIBUTING.md`** — prerequisites, setup, test/lint/typecheck, commit conventions, PR process.
- **GitHub issue templates** — bug report and feature request templates under `.github/ISSUE_TEMPLATE/`.
- **Adblock sidecar docs** — `docker/puppeteer-adblock/README.md` documents the patch mechanism, failure modes, build/use instructions, and SHA pin update procedure.

### Changed
- **`CACHE_URL`** is now the canonical cache backend env var; `VALKEY_URL` and `REDIS_URL` are accepted as backward-compatible aliases. Works with Redis, Valkey, and Dragonfly.
- **Wayback Machine tier** — fetched content is now prefixed with `> [via Wayback Machine, archived YYYY-MM-DD]` provenance header. Archive date is parsed from the CDX API timestamp.
- **llms-full.txt cache** — full document body is now stored in Valkey (TTL: `FETCH_CACHE_TTL_SECONDS`) to survive process restarts. In-process L1 cache capped at 10MB.
- **Domain record writes** — replaced in-process per-hostname Promise queue with atomic WATCH/MULTI/EXEC via `cacheAtomicUpdate`. Correct under multiple process instances sharing the same Valkey backend.
- **Adblock sidecar** — logs wrapped `puppeteer-service` version on startup.

### Fixed
- `assertPublicUrl` (`src/fetch-utils.ts`) — added inline comment documenting that `http://` is intentionally permitted.
- `_clearWriteLocksForTests` test stub removed from production export (`src/domain-db.ts`).

### Security
- `src/tiers/wayback.ts` — `closest.url` from CDX API now validated to `https://web.archive.org/` origin before fetch (F-01).

## [3.8.0] - 2026-06-05

### Added
- **Kiwix fast path** — when `KIWIX_URL` is set, fetch requests for Wikipedia (`en.wikipedia.org`), Stack Overflow (`stackoverflow.com`), and Arch Wiki (`wiki.archlinux.org`) are intercepted before the Firecrawl/Crawl4AI cascade and served from the local Kiwix ZIM archive. Eliminates the 100% tier-1 failure rate for `en.wikipedia.org`. Feature is fully gated by the `KIWIX_URL` env var — zero overhead when unset.

## [3.7.0] - 2026-05-18

### Added
- **`language` parameter** on `search`, `search_and_fetch`, and `search_and_summarize` tools. Accepts a BCP-47 language code (e.g. `en`, `de`) or `all`. Omitting it preserves the SearXNG instance default.
- **PDF routing**: `.pdf` URLs are now detected (`isPdfUrl`) and routed directly to Crawl4AI (tier 2), bypassing Firecrawl which cannot extract PDF text. `rawFetch` also throws a descriptive error if it receives `application/pdf` content instead of silently returning binary noise.
- **Wayback Machine tier-4** (opt-in): when `WAYBACK_ENABLED=true`, pages that fail all three tiers are looked up in the Wayback Machine CDX API and fetched from the most recent snapshot. Results get an `[Archived]` title prefix. Disabled by default — no outbound archive.org traffic unless opted in.
- **Test coverage**: added `tests/tools.test.ts`, `tests/ollama.test.ts`, and `tests/tiers/{firecrawl,crawl4ai,raw,wayback}.test.ts`; expanded `tests/search.test.ts`. Coverage up from ~57% to ~80%+ by line count.

### Changed
- `tools.ts` handler closures extracted into named exported functions (`handleSearch`, `handleSearchAndFetch`, `handleSearchAndSummarize`, `handleFetchUrl`, `handleClearCache`) for testability. `registerTools` behavior unchanged.
- Adblock sidecar (`docker/puppeteer-adblock/init-adblock.js`) now guards against double-load via `NODE_OPTIONS` inheritance. Eliminates ~1.5s duplicate filter-list fetch on container start. **Requires container rebuild**: `docker compose -f ~/docker/firecrawl-simple/docker-compose.yml up -d --build firecrawl-puppeteer`.

## [3.6.0] - 2026-05-18

### Changed
- NATS client migrated from `nats` v2 (deprecated) to `@nats-io/nats-core` + `@nats-io/transport-node` v3. No behavior change; addresses install-time deprecation warning. Lazy-import discipline preserved — packages are not loaded unless `NATS_URL` is set.
- `tier_stats_30d` now actually implements a 30-day window (was cumulative in v3.5.0). Stale failures no longer haunt domains that have since recovered. Schema bumped to v2; v1 records are discarded on read and rebuild from new fetches (typically <24h of normal traffic). `pnpm dump-domain` output now shows per-tier success rate and days until window reset.
- Refactored `src/fetch.ts` from 601 lines to 296 by extracting tier-specific handlers into `src/tiers/{firecrawl,crawl4ai,raw,github}.ts`. Shared primitives moved to `src/fetch-utils.ts`. Pure code-move; no behavior change. Eases future per-tier modifications.

### Security
- `fetchRawHtmlForMetadata` now calls `assertPublicUrl()` before fetching — parity with the SSRF-08 guard already present on `rawFetch`. No behavior change for normal usage; protects against future callers with internal URLs.

## [3.5.0] - 2026-05-17

### Added
- **Adblock sidecar** — new `docker/puppeteer-adblock/` directory ships a Dockerfile + `init-adblock.js` that layers `@ghostery/adblocker-puppeteer` (EasyList + EasyPrivacy by default) on top of the upstream `trieve/puppeteer-service-ts:v0.0.6` puppeteer service used by Firecrawl. Base image pinned by SHA256 digest (security check DC-01). The init script is loaded via `NODE_OPTIONS=--require` and monkey-patches `puppeteer.launch()` to wrap every new page with the blocker — no fork of the upstream `api.ts` needed. Configurable via `ADBLOCK_DISABLE=true`, `ADBLOCK_FILTERS_URL=<csv>`, and `ADBLOCK_REFRESH_HOURS=<n>`. Filter lists rebuild on the configured cadence (default 168 h). The firecrawl-simple `docker-compose.yml` already points the `firecrawl-puppeteer` service at this build context — `docker compose up -d --build firecrawl-puppeteer` rebuilds and rolls.
- **Data-driven tier routing** — before kicking off the fetch cascade, `src/routing.ts` reads each domain's `tier_stats_30d` and skips any tier whose success rate is below 30% over at least 10 attempts. Operator override via the new `tier_skip` key in `domains.json` (e.g. `{"unihertz.com": ["tier1"]}`) forces a skip regardless of stats. Cold-start domains (<10 attempts) keep the default cascade. Each skip emits `searxng.fetch.tier.skipped` with `reason: low_success_rate` or `operator_override` and increments the `searxng_fetch_total{outcome=skipped}` counter.
- **Per-domain capability database** — `src/domain-db.ts` records what searxng-mcp learns about each domain on every fetch: tier-1/2/3 attempt counts, robots.txt presence and our allowed-status, llms-full.txt presence and size, and JSON-LD / og:title sampling counts. Records live in Valkey under `domain:<hostname>` (90-day TTL, schema_version: 1). Concurrent writes for the same hostname are serialized through an in-process write queue so the tier-attempt, robots-probe, and post-extract-sample recorders that fire in parallel during one fetch don't clobber each other. New `pnpm dump-domain <hostname>` CLI pretty-prints the record for operator inspection.
- **llms.txt fast path** — for whitelisted documentation domains (`docs.anthropic.com`, `docs.openai.com`, `docs.stripe.com`, `docs.crawl4ai.com`, `docs.firecrawl.dev`, `docs.cursor.com`), `fetchPage` first tries `<origin>/llms-full.txt` and extracts the matching page section before invoking any tier. The probe outcome (present/absent) is cached in Valkey for 24 h / 7 d respectively; the large body itself is held in-process for the lifetime of the MCP process (Anthropic's file is ~76 MB, well over what makes sense to round-trip through Valkey on every request). Domains and section matching configurable via the new `llms_txt` array in `domains.json`.
- **Observability** — opt-in OpenTelemetry traces and metrics. With `OTEL_EXPORTER_OTLP_ENDPOINT` set, the server emits per-tool, per-tier, and per-stage spans (`tool.<name>`, `searxng_request`, `expand_query`, `rerank`, `fetch`, `tier1_firecrawl`, `tier2_crawl4ai`, `tier3_rawfetch`, `post_extract`, `summarize_llm`) plus counters and histograms (`searxng_search_total`, `searxng_search_duration_seconds`, `searxng_fetch_total{tier, outcome}`, `searxng_fetch_duration_seconds`, `searxng_cache_total`, `searxng_errors_total`). All OTel packages are lazy-loaded — no runtime cost when the env var is unset.
- **NATS event publishing** — opt-in via `NATS_URL`. Fire-and-forget core-NATS publishes on subjects `searxng.search.requested`, `searxng.search.completed`, `searxng.fetch.requested`, `searxng.fetch.tier.miss`, `searxng.fetch.tier.skipped`, `searxng.fetch.completed`, `searxng.cache.hit`, `searxng.cache.miss`, `searxng.error`. Each envelope carries `request_id` and (when OTel is active) `trace_id`, so subscribers can correlate events with traces. Subject prefix configurable via `NATS_SUBJECT_PREFIX`.
- **Request context** — AsyncLocalStorage-backed `request_id` propagation across every tool invocation, so a single tool call's fetches, cache lookups, and emitted events all share one id.
- JSON-LD Article post-extraction — when a tier-1/2/3 fetch returns raw HTML containing a Schema.org `Article`, `NewsArticle`, `BlogPosting`, or `TechArticle` block, `headline` and `articleBody` are extracted and used in preference to chrome-only text. Walks `@graph` arrays; size-capped JSON parse (1 MB) with try/catch.
- Title cascade — new `extractTitle()` helper applies `og:title` → `twitter:title` → `<title>` (with publisher-suffix stripping) → first `<h1>` → URL fallback when post-extraction runs.
- Tier-2 Readability comparison — when Crawl4AI returns content, JSDOM+Readability now also runs over `result.html`; preferred when its text is longer than Crawl4AI's markdown (or unconditionally when Crawl4AI returns <500 chars).
- robots.txt compliance — pre-fetch check using the `robots-parser` package; per-origin result cached 24 h in Valkey under `robots:<origin>`. Disallowed fetches throw `RobotsDisallowedError` and log `skipped_robots url=… reason=…`.
- Honest `User-Agent` — `searxng-mcp/3.5.0 (+https://github.com/TadMSTR/searxng-mcp; personal research)` now sent on tier-3 raw fetches and GitHub API/raw requests.
- Firecrawl scrape requests now ask for both `markdown` and `html` so the JSON-LD/title post-extraction pass runs on tier-1 results too.

### Changed
- Tier handlers internally return an optional `html` field used by the post-extraction pipeline. The persisted cache payload remains `{ title, url, text }` (HTML is not cached).

### Security
- `rawFetch` now enforces `assertPublicUrl()` internally as a defensive guard — all current callers go through `fetchPage` which guards, but the export was a footgun (audit finding L1 / SSRF-08).
- Redirect-block error message no longer echoes the `Location` header back to the MCP caller — a misconfigured redirect to an internal address would have surfaced the target URL (audit finding L2 / OE-02).
- HTML body reads in `rawFetch` and the new `fetchRawHtmlForMetadata` are now bounded at 2 MB via a streaming reader, matching the existing `robots.ts` cap. Prevents JSDOM-amplified memory hazards on large pages (audit finding L3 / IV-14).
- `NATS_CREDS` env var now actually authenticates via `credsAuthenticator(readFileSync(...))` instead of the previous no-op assignment. Both `node:fs` and `credsAuthenticator` stay inside the existing lazy-import block (audit finding L4).

## [3.4.0] - 2026-05-17

### Added
- `OLLAMA_API_KEY` env var support — when set, adds `Authorization: Bearer <key>` to Ollama requests in `expandQuery` and `summarizePages`. No behavior change when unset.
- `OLLAMA_EXPAND_MODEL` env var (default `qwen3:4b`) — overrides the model used by `expandQuery` without a rebuild.
- `OLLAMA_SUMMARIZE_MODEL` env var (default `qwen3:14b`) — overrides the model used by `summarizePages` without a rebuild. To use in scoped-mcp, add these to the env block of the relevant manifest.
- Tier-success logging to PM2 error log — each `fetchPage` call now logs `tier1 miss`, `tier2 hit/miss`, or `tier3 fallback` lines (stderr, `key=value` format) for fetch utilization analysis.
- `@mozilla/readability` + `jsdom` for clean article extraction in tier-3 (`rawFetch`). Non-article pages (SPAs, search results) fall back to raw HTML slice as before.
- Crawl4AI `fit_markdown` support — `search_and_summarize` now requests noise-filtered content from Crawl4AI; other callers continue to use `raw_markdown`.
- Crawl4AI title extraction — result title is now pulled from `metadata.title` instead of defaulting to the URL.

### Fixed
- Fetch cache truncation bug: `search_and_summarize` (which fetches at 4000 chars) could cache a truncated result that later `fetch_url` calls received. Pages are now always fetched and cached at 8000 chars; the caller's `maxChars` is applied on read.
- Valkey error handler now calls `client.disconnect()` before nulling the reference, preventing stale TCP connection accumulation on repeated Valkey drops.
- Tighten `pnpm.overrides` to resolve transitive CVEs in `@modelcontextprotocol/sdk` deps (`fast-uri`, `hono`, `ip-address`).

### Changed
- `cacheClear` now uses `SCAN` instead of `KEYS` for pattern-based cache invalidation — non-blocking on large keyspaces.

## [3.3.0] - 2026-04-19

### Added
- npm publishing via `@tadmstr/searxng-mcp` — installable with `npx @tadmstr/searxng-mcp`
- `bin` field in package.json for CLI entry point
- `repository` field in package.json linking to GitHub
- Release workflow publishes to npm with `--provenance` attestation on every version tag

### Changed
- Package name changed from `searxng-mcp` to `@tadmstr/searxng-mcp` (org-scoped)
- GitHub Actions SHA pins upgraded to current major versions (checkout v6, setup-node v6, upload-artifact v7, download-artifact v8)
- `@modelcontextprotocol/sdk` updated to 1.29.0; `pnpm.overrides` added for vulnerable transitive deps (`path-to-regexp`, `hono`, `@hono/node-server`)

### Removed
- Unused `BOOST_FACTOR` constant from `src/domains.ts`

## [3.2.1] - 2026-04-19

### Added
- GitHub Actions CI workflow — Node.js 20/22 matrix, type-check, Biome lint, Vitest tests, `pnpm audit --prod` (SHA-pinned actions)
- GitHub Actions release workflow — tag-triggered, builds + tests + `pnpm pack`, creates GitHub Release with tarball attached
- Biome linter (`biome.json`) — single-binary TypeScript linter and formatter; `pnpm lint` / `pnpm lint:fix` scripts
- Security section in README — consolidates SSRF/URL safety, redirect protection (v3.1.0 feature, previously undocumented in README), dependency auditing, credential handling, input validation

### Changed
- `package.json` — added `packageManager` (pnpm@10.30.3), `engines` (node >=20), `files` (clean tarball scope) fields
- README — Claude Code, CI, and License badges in header; Node.js prerequisite updated from 22+ to 20+; provenance note linking to homelab-agent
- AGENTS.md — full rewrite to reflect current 5-tool / 9-module architecture (was stale: 3 tools, single-file structure)

### Fixed
- `src/domains.ts`, `src/reranker.ts`, `src/config.ts`, `src/fetch.ts` — `Number.isNaN` instead of global `isNaN`, template literals, literal key access, unused variable prefix

## [3.2.0] - 2026-04-07

### Added
- Recency weighting in reranker — blends `publishedDate`-based exponential decay score
  with the cross-encoder relevance score (90-day decay constant, weight 0.15 by default).
  Surfaces fresher results within relevance-close clusters without overriding large
  relevance gaps. Configurable via `RERANK_RECENCY_WEIGHT` env var; set to `0` to disable.
  Skipped automatically when `time_range` is set (pool is already date-filtered).

### Changed
- Reranker now requests scores for the full result pool rather than only the final topN,
  enabling post-score re-ordering across all candidates.

## [3.1.0] - 2026-04-07

### Added
- Crawl4AI fetch adapter as second-tier fallback in the fetch cascade (`CRAWL4AI_URL` env var) — uses `markdown.raw_markdown` for clean content extraction on JS-heavy or Firecrawl-failing pages; skipped silently if `CRAWL4AI_URL` is not set
- Raw HTTP fetch as third-tier fallback — ensures `fetch_url` never fails silently when both Firecrawl and Crawl4AI are unavailable
- `CRAWL4AI_API_TOKEN` env var — optional Bearer token for Crawl4AI instances with API token protection

### Fixed
- `search`, `search_and_fetch`, `search_and_summarize`: `expand` parameter coercion switched to `z.coerce.boolean()` — fixes `MCP error -32602: Expected boolean, received string` when MCP serialization coerces `true` to `"true"`
- Fetch cascade falls through to Crawl4AI on empty Firecrawl response — Firecrawl returns `success: true` with empty content on bot-blocked pages rather than throwing; now treated as a soft failure

### Security
- `fetch_url` now correctly blocks IPv6 private-range addresses in bracket notation — `::1`, ULA (`fc00::/7`), and link-local (`fe80::/10`) were not matched because `URL.hostname` returns brackets (e.g., `[::1]`) which the prior regexes didn't account for
- Block HTTP redirects in `rawFetch()` — prevents SSRF bypass via redirect chains to internal addresses
- Validate `task_id` format before use in Crawl4AI poll URL — prevents path traversal

## [3.0.2] - 2026-04-04

### Fixed
- `search_and_summarize`: added regex extraction of the JSON object before parsing — qwen3:14b occasionally appends trailing text after the JSON block, causing `JSON.parse` to throw and silently fall back on every call

## [3.0.1] - 2026-04-04

### Fixed
- `search_and_summarize`: increased summarization timeout from 15s to 45s — qwen3:14b over an HTTPS proxy requires ~17–35s depending on content length; 15s was reliably too short
- `search_and_summarize`: removed `format: "json"` from the Ollama chat request — grammar-constrained generation with qwen3 causes the request to hang indefinitely; the model follows JSON instructions from the prompt without it

## [3.0.0] - 2026-04-04

### Added
- `search_and_summarize` tool — searches, fetches top results, then summarizes via Ollama qwen3:14b; returns a structured `## Summary` block with a synthesized answer and a `## Sources` section (url, title, key_facts per source)
- 45-second summarization timeout with graceful fallback to raw fetch output when Ollama is unavailable or times out

### Security
- Removed hardcoded personal `OLLAMA_URL` default from public repo; `OLLAMA_URL` now defaults to empty string — `expand` and `search_and_summarize` features are call-gated and return a descriptive error when the env var is not set

## [2.2.0] - 2026-04-04

### Added
- `expand` parameter on `search` and `search_and_fetch` — when `true`, rewrites the query via Ollama qwen3:4b to improve recall before sending to SearXNG
- `EXPAND_QUERIES` environment variable — set to `true` to enable expansion globally without passing `expand=true` per call
- `OLLAMA_URL` environment variable — configures the Ollama API base URL for query expansion

### Security
- Deleted core dump files from repo history and added `core` pattern to `.gitignore`

## [2.1.0] - 2026-04-04

### Added
- Valkey result caching via `iovalkey` — search results cached for 1 hour, fetched pages for 24 hours
- `clear_cache` tool — purge search cache, fetch cache, or both; useful when researching fast-moving topics where cached results are stale
- Domain filtering via `domains.json` — global boost and block lists applied to all search results
- `domain_profile` parameter on `search`, `search_and_fetch`, and `fetch_url` — apply a named profile per query to adjust boost/block behavior
- Two built-in domain profiles: `homelab` (surfaces self-hosted/Linux docs) and `dev` (surfaces Stack Overflow, MDN, npm docs)
- Hot-reload of `domains.json` every 5 seconds — domain config changes apply without restarting the MCP server

### Security
- Blocked IPv6 loopback addresses (`::1`) in `assertPublicUrl` to prevent SSRF bypass via IPv6
- Committed `pnpm-lock.yaml` for reproducible builds

## [2.0.0] - 2026-03-20

### Added
- `search_and_fetch` tool — searches, reranks, then fetches full content of the top 1–3 results in a single call
- `fetch_url` tool — fetch and extract readable content from any URL; GitHub URLs use the GitHub API, all others use Firecrawl
- Native GitHub URL handling via the GitHub API (repos, files, issues, PRs) without requiring Firecrawl
- `time_range` parameter on `search` and `search_and_fetch` — filter results to `day`, `week`, `month`, or `year`
- `fetch_count` parameter on `search_and_fetch` — fetch full content for 1–3 top results (default 1)
- All service URLs (`SEARXNG_URL`, `FIRECRAWL_URL`, `RERANKER_URL`) configurable via environment variables
- `AGENTS.md` for AI agent orientation

### Changed
- Numeric tool parameters use `z.coerce.number()` — accepts both string and number inputs to handle MCP serialization quirks

### Security
- Applied findings from initial security audit (SSRF protections, input validation)

## [1.0.0] - 2026-03-12

### Added
- `search` tool — web search via self-hosted SearXNG with ML reranking via a local reranker service
- Firecrawl integration for full-page content extraction (JS-rendered pages, clean markdown output)
- Result reranking using a local ML model with fallback to raw SearXNG ordering when the reranker is unavailable
- Category filtering: `general`, `news`, `it`, `science`

[Unreleased]: https://github.com/TadMSTR/searxng-mcp/compare/v3.18.0...HEAD
[3.18.0]: https://github.com/TadMSTR/searxng-mcp/compare/v3.17.0...v3.18.0
[3.17.0]: https://github.com/TadMSTR/searxng-mcp/compare/v3.16.0...v3.17.0
[3.16.0]: https://github.com/TadMSTR/searxng-mcp/compare/v3.15.1...v3.16.0
[3.15.1]: https://github.com/TadMSTR/searxng-mcp/compare/v3.15.0...v3.15.1
[3.15.0]: https://github.com/TadMSTR/searxng-mcp/compare/v3.14.1...v3.15.0
[3.14.1]: https://github.com/TadMSTR/searxng-mcp/compare/v3.14.0...v3.14.1
[3.14.0]: https://github.com/TadMSTR/searxng-mcp/compare/v3.13.0...v3.14.0
[3.13.0]: https://github.com/TadMSTR/searxng-mcp/compare/v3.12.0...v3.13.0
[3.12.0]: https://github.com/TadMSTR/searxng-mcp/compare/v3.11.0...v3.12.0
[3.11.0]: https://github.com/TadMSTR/searxng-mcp/compare/v3.10.0...v3.11.0
[3.10.0]: https://github.com/TadMSTR/searxng-mcp/compare/v3.9.0...v3.10.0
[3.9.0]: https://github.com/TadMSTR/searxng-mcp/compare/v3.8.0...v3.9.0
[3.8.0]: https://github.com/TadMSTR/searxng-mcp/compare/v3.7.0...v3.8.0
[3.7.0]: https://github.com/TadMSTR/searxng-mcp/compare/v3.6.0...v3.7.0
[3.6.0]: https://github.com/TadMSTR/searxng-mcp/compare/v3.5.0...v3.6.0
[3.5.0]: https://github.com/TadMSTR/searxng-mcp/compare/v3.4.0...v3.5.0
[3.4.0]: https://github.com/TadMSTR/searxng-mcp/compare/v3.3.0...v3.4.0
[3.3.0]: https://github.com/TadMSTR/searxng-mcp/compare/v3.2.1...v3.3.0
[3.2.1]: https://github.com/TadMSTR/searxng-mcp/compare/v3.2.0...v3.2.1
[3.2.0]: https://github.com/TadMSTR/searxng-mcp/compare/v3.1.0...v3.2.0
[3.1.0]: https://github.com/TadMSTR/searxng-mcp/compare/v3.0.2...v3.1.0
[3.0.2]: https://github.com/TadMSTR/searxng-mcp/compare/v3.0.1...v3.0.2
[3.0.1]: https://github.com/TadMSTR/searxng-mcp/compare/v3.0.0...v3.0.1
[3.0.0]: https://github.com/TadMSTR/searxng-mcp/compare/v2.2.0...v3.0.0
[2.2.0]: https://github.com/TadMSTR/searxng-mcp/compare/v2.1.0...v2.2.0
[2.1.0]: https://github.com/TadMSTR/searxng-mcp/compare/v2.0.0...v2.1.0
[2.0.0]: https://github.com/TadMSTR/searxng-mcp/compare/v1.0.0...v2.0.0
[1.0.0]: https://github.com/TadMSTR/searxng-mcp/releases/tag/v1.0.0
