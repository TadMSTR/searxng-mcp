<!-- Split out of README.md in v3.24.0 (vikunja#683). The README had reached 905 lines / 70KB, at which point it was a reference manual pretending to be an introduction. -->

# Tools

| Tool | Description | Key Parameters |
|------|-------------|----------------|
| `search` | Search via SearXNG with local reranking. Fetches a wider result pool, reranks by relevance, returns top N. SearXNG's native direct answers, infoboxes, spelling corrections, and related suggestions are surfaced above the list and in `structuredContent`. | `query`, `num_results` (1–20), `category`, `time_range`, `domain_profile`, `expand`, `language`, `engines`, `site`, `min_score` |
| `search_and_fetch` | Search, rerank, then fetch full content of the top result(s) using the fetch cascade (Firecrawl → Crawl4AI → raw HTTP). | `query`, `category`, `time_range`, `fetch_count` (1–3), `domain_profile`, `expand`, `language`, `engines`, `site`, `min_score` |
| `search_and_summarize` | Search, fetch top results, then synthesize a summary with citations via Ollama (`OLLAMA_SUMMARIZE_MODEL`). Falls back to raw fetched content if Ollama is unavailable — the fallback announces itself with a leading `--- summarization unavailable (<kind>: <detail>) — the text below is raw fetched pages, NOT a synthesis ---` marker, so a caller can always tell a synthesis from a degradation. | `query`, `fetch_count` (1–5), `category`, `time_range`, `domain_profile`, `expand`, `language`, `engines`, `site`, `min_score` |
| `fetch_url` | Fetch and extract readable markdown from any public URL. GitHub repo, file, directory and release URLs take the GitHub fast path (other GitHub pages use the cascade); YouTube video URLs return the transcript and Reddit thread URLs return post+comments (both opt-in via robots, see below); all others use the fetch cascade (Firecrawl → Crawl4AI → raw HTTP). Trimmed to a token budget (default ~8,000 chars). | `url`, `domain_profile`, `max_tokens`, `target_selector`, `wait_for_selector` |
| `crawl_site` | Crawl a site and return a manifest of URL/title/snippet for each page. Tries Firecrawl crawl first, falls back to sitemap parsing, then BFS (opt-in server-side via `CRAWL_BFS_ENABLED`). A start URL with a path (`https://example.com/docs`) limits every strategy to pages under that path unless `include_path` is given; `include_path: "/"` crawls the whole site. `same_domain_only` (default `true`) keeps only pages on the start URL's hostname, on every strategy, and the result notes how many URLs it dropped. `false` follows off-site links only through BFS, whose every fetch is SSRF-guarded, so it needs `CRAWL_BFS_ENABLED`; without it the crawl stays on the site and the result says so. Firecrawl is never asked to follow external links. Full page content is cached in Valkey so follow-up `fetch_url` calls are zero-cost. | `url`, `max_pages` (default: `CRAWL_MAX_PAGES_DEFAULT`, max 100), `same_domain_only`, `include_path`, `exclude_path` |
| `clear_cache` | Purge the search cache, fetch cache, crawl manifest cache, or all. Useful when researching fast-moving topics where cached results may be stale. | `target` (`search`, `fetch`, `crawl`, `all`) |
| `domain_stats` | Read-only view of the [domain capability database](architecture.md#domain-capability-database). With `hostname`: one domain's per-tier success rates and capability flags. Without: an aggregate across all tracked domains (per-tier success, worst failing domains, seen-but-never-fetched count). Returns MCP structured output (`structuredContent`) for programmatic thresholding. | `hostname` (optional) |

## Parameters

**`category`** — `general` (default), `news`, `it`, `science`

**`time_range`** — `day`, `week`, `month`, `year` — limits results by publication date. Omit for all-time results.

**`fetch_count`** — number of top reranked results to fetch full content for (default `1`, max `3` for `search_and_fetch`; default `3`, max `5` for `search_and_summarize`).

**`domain_profile`** — apply a named domain filter profile: `homelab` (surfaces self-hosted/Linux docs) or `dev` (surfaces Stack Overflow, MDN, npm). Omit for default filters.

**`expand`** — when `true`, rewrites the query via Ollama (`OLLAMA_EXPAND_MODEL`) before searching to improve recall. Requires `OLLAMA_URL`. Defaults to the `EXPAND_QUERIES` env var value.

**`language`** — BCP-47 language code (e.g. `en`, `de`) or `all` to restrict to a specific language. Omit to use the SearXNG instance default. Available on `search`, `search_and_fetch`, and `search_and_summarize`.

**`engines`** — comma-separated SearXNG engine names to restrict the search to (e.g. `google,duckduckgo`). Forwarded verbatim; unknown/disabled engines degrade to fewer results rather than erroring. Available on all three search tools.

**`site`** — restrict results to one domain or a list (e.g. `github.com` or `["github.com", "gitlab.com"]`). Applied best-effort as a `site:` query operator — most engines (Google, Bing, DDG, Brave) honor it, some ignore it. Available on all three search tools.

**`max_tokens`** (`fetch_url`) — approximate token budget for returned content (chars ≈ tokens × 4). Omit for the ~2,000-token / 8,000-char default; max 10,000 tokens.

**`target_selector`** (`fetch_url`) — CSS selector to scope extraction to a specific element (e.g. `article`, `main .content`). Honored natively by Firecrawl/Crawl4AI and applied client-side on the raw-HTTP tier; ignored by fast paths and when it matches nothing.

**`wait_for_selector`** (`fetch_url`) — CSS selector to wait for before extracting, for JS-rendered pages. Honored by the rendering tiers (Firecrawl/Crawl4AI); ignored on raw HTTP (no JS).

## Resources

Two read-only MCP Resources, additive to the tools above.

| URI | What it returns |
|-----|-----------------|
| `config://searxng-mcp` | Effective configuration and capability state — which backing services are wired, the three-state capability line, behaviour switches and tunables, and which credentials are configured. |
| `stats://domains` | Aggregate view of the domain capability database, mirroring the aggregate mode of `domain_stats`. Reports `available: false` with a reason when the database cannot be read, which is **not** the same as it being empty. |

`config://searxng-mcp` never includes a credential value. Secrets are reported as a
boolean — configured or not — and every URL is stripped of inline userinfo before it is
emitted, because Basic Auth in `SEARXNG_URL` and an inline password in `CACHE_URL` are both
supported. The payload is built from an allowlist rather than by dumping config and removing
known secrets, so a newly-added field cannot leak by default.

**If you're behind an MCP proxy rather than talking to this server directly, verify it forwards
`resources/*`.** Many proxies re-register upstream tools on their own server instead of
forwarding the wire protocol generically, and drop Resources silently as a result — the tools
still work, only the Resources go missing. See
[Deployment](deployment.md#mcp-resources-through-a-proxy) for a worked example of checking
this.

## GitHub URLs

Some GitHub URLs are handled natively without Firecrawl: `raw.githubusercontent.com`, `api.github.com`, and the `github.com` shapes listed below. Every other GitHub page takes the normal fetch cascade (see the end of this section). `githubFetch` dispatches on hostname and, for `github.com`, on the URL's shape:

- **Repo root** (`github.com/owner/repo`, no query) — fetches the README via the GitHub API. With a query (`?tab=security-ov-file`) it takes the cascade, since the query can name another document
- **File blob** (`github.com/owner/repo/blob/branch/path/to/file`) — rewrites to and fetches raw content from `raw.githubusercontent.com`
- **Directory** (`github.com/owner/repo/tree/branch/path`) — that directory's README at that ref; a file listing if it has none. A ref with a slash (`tree/feature/topic/docs`) is resolved against the repo's branches and tags; if that lookup fails, the fetch fails rather than guess (the lookup error is recorded as the GitHub tier's failure reason)
- **Releases** (`github.com/owner/repo/releases`, `…/releases/latest`, `…/releases/tag/<tag>`) — release notes from the releases API as markdown (the list is the 10 most recent, newest first). With a query (`?page=2`) they take the cascade
- **Raw file** (`raw.githubusercontent.com/...`) — fetched directly as-is
- **API** (`api.github.com/...`) — response decoded (base64 `content` fields) or pretty-printed as JSON

Direct `raw.githubusercontent.com` and `api.github.com` URLs previously matched only `github.com` and fell through to the HTML-scraping tier cascade, which cannot render a raw text file or bare JSON response — they failed 100% of the time. They now take the GitHub fast path.

Any other `github.com` page — issues, pull requests, commits, wiki, owner pages, release asset downloads — is not handled here and takes the normal fetch cascade, which renders the page. Until 3.30.x those were claimed by the fast path too and answered with the **repo-root README**, with nothing in the result to say it was not the requested page.

When the fast path fails, the error names the cause (for example `GitHub fast-path fetch failed: GitHub raw fetch error: 404 Not Found`). A **file** URL (a `blob` URL or a `raw.githubusercontent.com` URL) then falls back to the normal fetch cascade instead of failing: a rate limit or upstream error need not lose the page. A **404 or 410 is final** and does not fall back (since 4.1.1): the file is gone, or private, and a cascade tier could only return GitHub's "File not found" page as if it were the file. The fallback sends the URL to every cascade tier, including the archive.org Wayback lookup when `WAYBACK_ENABLED` is set. If the cascade fails too, its error lists the GitHub reason first. Repo root, directory, release and `api.github.com` URLs still fail outright, because the cascade can't render them as the page they name. A 404 there usually means the path really is gone: a file moved, or a tag renamed.

Unauthenticated requests are rate-limited to 60/hour. Set `GITHUB_TOKEN` to raise this to 5,000/hour. The token is sent only for URLs shaped like the fast path's repository endpoints (README, contents, releases, ref lookup, raw files); any other api.github.com URL is fetched without it. The match is by URL shape, not by who built the URL, so a caller-supplied URL of those shapes gets the token for any repository it can read, including private-repo files and draft releases. Scope the token accordingly (see [configuration](configuration.md)).

---

[← Docs index](index.md) · [Architecture](architecture.md)
