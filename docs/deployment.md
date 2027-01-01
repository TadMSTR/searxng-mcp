<!-- Split out of README.md in v3.24.0 (vikunja#683). The README had reached 905 lines / 70KB, at which point it was a reference manual pretending to be an introduction. -->

# Install and deployment

## npm (recommended)

```bash
npm install -g @tadmstr/searxng-mcp
```

Or run directly with `npx`:

```bash
npx @tadmstr/searxng-mcp
```

## Minimal run (SearXNG only)

**A running [SearXNG](https://github.com/searxng/searxng) instance is the only requirement.**
Everything else is optional and improves a specific dimension — see [Prerequisites](configuration.md#prerequisites-and-service-setup).

```bash
SEARXNG_URL=http://localhost:8081 \
  FIRECRAWL_ENABLED=false CACHE_URL= RERANKER_URL= \
  npx @tadmstr/searxng-mcp
```

What works in this configuration: `search` returns ranked results, and `fetch_url` /
`search_and_fetch` return extracted page content via tier 3 (raw HTTP fetch + Readability, wholly
in-process). What does not: semantic reranking (results keep SearXNG's ordering), query expansion
and `search_and_summarize` (no LLM), caching (every call is live), JS-heavy page rendering, and
offline serving.

The startup capability line reports three states per capability, not two:
`on` (self-contained — nothing remote has to work for it to be true), `unverified` (configured,
but this process has never contacted the backend), and `off` (not configured). Nothing probes at
startup, so `unverified` is not a health failure — it's the honest absence of a health claim, not
an error. The command above prints exactly this:

```
capabilities on=tier3 unverified=none off=tier1,tier2,cache,reranker,llm,kiwix,hister,solver,wayback,otel,nats
```

`tier3` is the only thing `on`, because it is the only capability that is true without anything
remote working. `wayback` is `off` until you set `WAYBACK_ENABLED=true` — it is a feature flag,
not a default.

The three overrides are what make it a *clean* minimal run rather than merely a working one.
`FIRECRAWL_URL`, `CACHE_URL` and `RERANKER_URL` all have non-empty defaults, so left alone the
server spends the whole run talking to services that were never deployed — every fetch first
attempts a Firecrawl that is not there and books the failure into the domain capability
database, which then routes around a tier that was never broken, only absent.

`FIRECRAWL_ENABLED=false` is a real kill switch. `CACHE_URL` and `RERANKER_URL` have none, so
the lever is an empty string.

## The compose ladder

Four compose files in [`examples/`](../examples/), each a strict superset of the one above it. Start
at the rung that matches what you are willing to run; every rung's header comment states what
works, what does not, and which environment variable moves you up.

| Rung | File | Adds | Containers | RAM | Unlocks |
|---|---|---|---|---|---|
| 1 | [`compose.minimal.yml`](../examples/compose.minimal.yml) | SearXNG + searxng-mcp | 2 | ~600 MB | The least you can run |
| 2 | [`compose.crawl4ai.yml`](../examples/compose.crawl4ai.yml) | cache, Crawl4AI | 4 | ~6 GB | JS rendering, real caching |
| 3 | [`compose.reranker.yml`](../examples/compose.reranker.yml) | reranker | 5 | ~8 GB | Relevance reranking, `min_score` |
| 4 | [`compose.full.yml`](../examples/compose.full.yml) | Firecrawl, Ollama, Kiwix, NATS, adblock | 12 | ~24 GB | Summarisation, PDFs, offline corpora |

**Rung 2 is the recommended starting point** — the cache is the single largest latency win, and
Crawl4AI gets you JavaScript rendering for one container instead of Firecrawl's three.

```bash
cd examples
export SEARXNG_SECRET=$(openssl rand -hex 32)
docker compose -f compose.crawl4ai.yml up -d
```

Moving up a rung is `docker compose -f compose.<next>.yml up -d` — all four share a compose
project name, so compose reconciles in place rather than starting a second copy of what you
already had.

## Container image

Published to GHCR on every release tag:

```bash
docker pull ghcr.io/tadmstr/searxng-mcp:latest
```

```bash
docker run -d --name searxng-mcp -p 127.0.0.1:3001:3001 \
  -e SEARXNG_URL=http://searxng:8080 \
  -e SEARXNG_MCP_TRANSPORT=http \
  -e SEARXNG_MCP_AUTH_TOKEN="$(openssl rand -hex 32)" \
  ghcr.io/tadmstr/searxng-mcp:latest
```

Available tags, `linux/amd64`:

| Tag | Moves | Use it when |
|-----|-------|-------------|
| `v3.24.0` and `3.24.0` | never | You want a specific release pinned. Both spellings are published — the git tag carries the `v`, the conventional Docker tag does not. |
| `3.24` | to the newest stable `3.24.x` | You want patches automatically but not minor bumps. |
| `latest` | to the newest stable release | You want the current release and can tolerate minor bumps. |

Prereleases (`v3.24.0-rc1`) publish their exact tags only — they never move
`3.24` or `latest`.

The image runs as uid 1000 and is not root. Every published image has passed
the same smoke assertions CI runs — `/health` answers unauthenticated, `/mcp`
returns 401 without a bearer token and 200 with the right one — executed
against that exact image before it was pushed. Build provenance is attested
and pushed to the registry alongside it:

```bash
gh attestation verify oci://ghcr.io/tadmstr/searxng-mcp:latest --owner TadMSTR
```

Since 4.0.0 the image ships the default `domains.json` at `/app/domains.json` (earlier images
had none, so the llms.txt allowlist, boost/block lists and domain profiles were empty in every
container). On startup the server logs `domains: llms_txt=N boost=N block=N profiles=N`, or a
`WARNING` naming the path and the reason if the file can't be read or parsed. Zero counts mean
the file didn't load. The images run Node 24; running from source needs Node
`^22.22.2 || ^24.15.0 || >=26.0.0` (Node 20 and 25 are not supported).

### Verifying the registry copy directly

The attestation is also in GHCR, but **GHCR does not implement the OCI
referrers API** — `GET /v2/<name>/referrers/<digest>` returns
`404 MANIFEST_UNKNOWN` even for a digest that exists and has an attestation.

That 404 is easy to read as "there is no attestation". It is not. GHCR uses the
spec's *fallback tag* scheme instead, publishing the referrers index under a tag
named `sha256-<digest>`:

```bash
REPO=tadmstr/searxng-mcp
TOKEN=$(curl -s "https://ghcr.io/token?scope=repository:$REPO:pull&service=ghcr.io" \
  | python3 -c 'import json,sys; print(json.load(sys.stdin)["token"])')

# Resolve the tag to a digest...
DIGEST=$(curl -sI -H "Authorization: Bearer $TOKEN" \
  -H "Accept: application/vnd.oci.image.index.v1+json,application/vnd.docker.distribution.manifest.list.v2+json,application/vnd.oci.image.manifest.v1+json,application/vnd.docker.distribution.manifest.v2+json" \
  "https://ghcr.io/v2/$REPO/manifests/latest" \
  | tr -d '\r' | awk -F': ' '/[Dd]ocker-[Cc]ontent-[Dd]igest/{print $2}')

# ...then read the referrers index from the fallback tag (note ':' -> '-')
curl -s -H "Authorization: Bearer $TOKEN" \
  -H "Accept: application/vnd.oci.image.index.v1+json" \
  "https://ghcr.io/v2/$REPO/manifests/${DIGEST/:/-}" | python3 -m json.tool
```

which returns an index whose entry carries
`artifactType: application/vnd.dev.sigstore.bundle.v0.3+json` and
`dev.sigstore.bundle.predicateType: https://slsa.dev/provenance/v1`.

`cosign`, `oras` and `crane` implement the fallback and find this without any
of the above. A bare `curl` against `/referrers/` does not, and reports zero —
which is exactly how vikunja#689 came to conclude the attestation was missing.

Verified 2026-09-06 against both published images at v3.25.0 and v3.25.1.

## From source

```bash
git clone https://github.com/TadMSTR/searxng-mcp.git
cd searxng-mcp
pnpm install
pnpm build
```

Output: `build/src/index.js`

## Companion images

The reranker ships in this repo — `cd docker/reranker && docker compose up`, or pull `ghcr.io/tadmstr/searxng-mcp-reranker`. It is CPU-only, needs no API key, and has the model baked in so there is no cold start. See [`docker/reranker/README.md`](../docker/reranker/README.md).

Two adblocking sidecars are also published as images, one per fetch-tier group:

- `ghcr.io/tadmstr/searxng-mcp-adblock-proxy` — ad/tracker filtering for tiers 2 and 3. It is an
  **open forward proxy with no authentication**, so loopback or a private network only — see
  [`docker/adblock-proxy/README.md`](../docker/adblock-proxy/README.md) for placement. Its filter
  lists are fetched at **runtime**, from `ADBLOCK_FILTERS_URL` (defaulted to EasyList +
  EasyPrivacy) and reloaded on a schedule — the opposite approach from the playwright sidecar
  below, deliberately: only that image sits in front of an SSRF guard. If the startup load
  fails, it retries on a backoff capped by `ADBLOCK_RETRY_MAX_MINUTES` rather than running
  unfiltered until the next scheduled refresh; the details are in its README.
- `ghcr.io/tadmstr/searxng-mcp-playwright-adblock` — EasyList/EasyPrivacy filtering for
  Firecrawl v2's renderer (tier 1). This is an **upgrade** of upstream's existing
  `AD_SERVING_DOMAINS` token list, not a new capability — that list still applies underneath. It
  targets the **v2** renderer only; `docker/puppeteer-adblock/` covers v1 and does nothing on a
  v2 deployment. Note `FIRECRAWL_API_VERSION` defaults to **`v1`** in `src/config.ts`, so a stack
  wiring the playwright sidecar must set it to `v2` explicitly or tier-1 adblocking silently does
  nothing — `examples/compose.full.yml` sets it and says why. Its filter lists are vendored
  **at build time** (`docker/playwright-adblock/lists/`, checksum-verified against `SHA256SUMS`
  during the build) rather than downloaded from `easylist.to`, so the build no longer depends on
  that host being reachable. Refresh with `node docker/playwright-adblock/fetch-lists.mjs`, or
  let the weekly `adblock-lists-refresh.yml` workflow do it — it opens a PR that carries **no CI
  checks** (GitHub does not trigger workflows for a PR opened with `GITHUB_TOKEN`), so review the
  workflow run itself rather than looking for a green check; it verifies the lists before opening
  the PR. `ADBLOCK_FILTERS_URL` still exists on this image too, as an opt-in runtime override —
  unset by default, so the vendored lists are what ships. See
  [`docker/playwright-adblock/README.md`](../docker/playwright-adblock/README.md).

For a full local topology including Firecrawl, Crawl4AI, Ollama, Kiwix, the adblock proxy, and NATS, see rung 4 of [the compose ladder](#the-compose-ladder) — [`examples/compose.full.yml`](../examples/compose.full.yml).

## MCP Client Configuration

### Claude Code (CLI)

The recommended approach uses `claude mcp add-json` to register the server with full env var support:

```bash
claude mcp add-json searxng --scope user '{
  "command": "npx",
  "args": ["-y", "@tadmstr/searxng-mcp"],
  "env": {
    "SEARXNG_URL": "http://localhost:8081",
    "FIRECRAWL_URL": "http://localhost:3002",
    "RERANKER_URL": "http://localhost:8787",
    "OLLAMA_URL": "http://localhost:11434",
    "CACHE_URL": "redis://localhost:6379",
    "CACHE_TTL_SECONDS": "3600",
    "FETCH_CACHE_TTL_SECONDS": "86400",
    "EXPAND_QUERIES": "false",
    "CRAWL4AI_URL": "http://localhost:11235"
  }
}'
```

This writes to `~/.claude.json`. Do not add searxng to `~/.claude/settings.json` — that file is not used for MCP env var injection in Claude Code.

### Claude Desktop (`claude_desktop_config.json`)

```json
{
  "mcpServers": {
    "searxng": {
      "command": "npx",
      "args": ["-y", "@tadmstr/searxng-mcp"],
      "env": {
        "SEARXNG_URL": "http://localhost:8081",
        "FIRECRAWL_URL": "http://localhost:3002",
        "RERANKER_URL": "http://localhost:8787",
        "OLLAMA_URL": "http://localhost:11434",
        "CACHE_URL": "redis://localhost:6379",
        "CRAWL4AI_URL": "http://localhost:11235"
      }
    }
  }
}
```

### LibreChat (`librechat.yaml`)

```yaml
mcpServers:
  searxng:
    type: stdio
    command: node
    args:
      - /path/to/searxng-mcp/build/src/index.js
    env:
      SEARXNG_URL: http://localhost:8081
      FIRECRAWL_URL: http://localhost:3002
      RERANKER_URL: http://localhost:8787
      OLLAMA_URL: http://localhost:11434
      CACHE_URL: redis://localhost:6379
      CRAWL4AI_URL: http://localhost:11235
```

### MCP Resources through a proxy

Resources (`config://searxng-mcp`, `stats://domains`) are a separate JSON-RPC surface from
tools — `resources/list` / `resources/read`, not `tools/list` / `tools/call`. A proxy that
re-registers upstream tools on its own server, rather than forwarding the wire protocol
generically, carries the tools through fine and drops Resources without any error — there is
nothing to catch, because the client that dropped them never advertised support in the first
place.

Verified against one such proxy, scoped_mcp 1.14.0: its `mcp_proxy` calls only `list_tools()`
and `call_tool()` on the upstream client and re-registers the results on its own server — there
is no generic forwarding path, and `grep -rln "list_resources\|read_resource"` over its tree
returns zero files. Resources reach direct MCP clients (Claude Code, Claude Desktop, LibreChat)
without issue; they do not reach a client sitting behind that proxy. The seven tools are
unaffected either way.

If you're deploying behind a different proxy, check whether it implements `resources/list` and
`resources/read` before relying on either Resource — a tool-only proxy is a common shape to hit,
not something specific to the proxy above.

## Transport

**stdio** (default) — compatible with Claude Code MCP plugin and LibreChat `stdio` config.

**HTTP** — set `SEARXNG_MCP_TRANSPORT=http` to run as a shared HTTP/SSE server suitable for multi-client deployments or Docker-based setups. Binds to `SEARXNG_MCP_HOST:SEARXNG_MCP_PORT` (default `127.0.0.1:3001`):

```bash
SEARXNG_MCP_TRANSPORT=http SEARXNG_MCP_PORT=3001 npx @tadmstr/searxng-mcp
```

Register with Claude Code against an HTTP server:

```bash
claude mcp add-json searxng --scope user '{
  "type": "http",
  "url": "http://localhost:3001/mcp"
}'
```

Sessions are keyed by the `Mcp-Session-Id` header, so multiple clients can connect to the same shared process concurrently. Idle sessions are swept after `HTTP_SESSION_IDLE_TIMEOUT_MS` and hard-capped at `HTTP_MAX_SESSIONS` — see [Configuration](configuration.md).

### HTTP transport authentication

The HTTP transport is **unauthenticated by default**, which is safe only because it binds `127.0.0.1` by default. If you change `SEARXNG_MCP_HOST` to anything else — including `0.0.0.0`, which is what running in a container requires — set `SEARXNG_MCP_AUTH_TOKEN` as well:

```bash
SEARXNG_MCP_AUTH_TOKEN=$(openssl rand -hex 32)
```

When it is set, every request except `GET /health` must carry the token as an [RFC 6750](https://datatracker.ietf.org/doc/html/rfc6750) bearer credential:

```
Authorization: Bearer <token>
```

Anything else — no header, a different scheme, a wrong token — gets `401` with `WWW-Authenticate: Bearer` and a JSON-RPC error body. The response is identical in all three cases and never echoes the presented credential. Tokens are compared as SHA-256 digests, so the comparison is constant-time and leaks no length information.

Registering an authenticated server with Claude Code:

```bash
claude mcp add-json searxng --scope user '{
  "type": "http",
  "url": "http://localhost:3001/mcp",
  "headers": {"Authorization": "Bearer <token>"}
}'
```

Leaving the variable unset preserves the previous behaviour exactly, so stdio users and existing loopback-bound HTTP deployments need no change. There is no per-caller authorization model — a single token authenticates *access to the server*, not a particular client identity. On startup, a non-loopback bind with no token logs a warning.

**`GET /health` is deliberately exempt** from the check. It is the container healthcheck and the monitoring liveness probe, it takes no input, and its response (`status`, `cache`, `sessions`) carries no secrets.

**`GET /health`** — unauthenticated liveness probe, localhost-bound alongside the MCP endpoint. Pings Valkey through the bounded cache command timeout (so the check itself can never hang) and returns:

```json
{"status": "ok", "cache": "up", "sessions": 3}
```

or, when the cache backend is unreachable:

```json
{"status": "degraded", "cache": "degraded", "sessions": 3}
```

`sessions` is the live HTTP session count. Useful for sysadmin monitoring to detect a degraded cache from the MCP side without instrumenting the cache backend directly.

---

[← Docs index](index.md) · [Configuration](configuration.md)
