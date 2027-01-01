# searxng-mcp

Private web search MCP: SearXNG metasearch → ML reranking → 4-tier fetch cascade (Firecrawl / Crawl4AI / raw / Wayback) with per-domain learning, Ollama query expansion and synthesis. No third-party search or LLM API.

[![Built with Claude Code](https://img.shields.io/badge/Built_with-Claude_Code-6B57FF?logo=claude&logoColor=white)](https://claude.ai/code)
[![CI](https://github.com/TadMSTR/searxng-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/TadMSTR/searxng-mcp/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@tadmstr/searxng-mcp)](https://www.npmjs.com/package/@tadmstr/searxng-mcp)
[![OpenSSF Scorecard](https://api.securityscorecards.dev/projects/github.com/TadMSTR/searxng-mcp/badge)](https://scorecard.dev/viewer/?uri=github.com/TadMSTR/searxng-mcp)
[![License](https://img.shields.io/github/license/TadMSTR/searxng-mcp)](LICENSE)

## What it is

An MCP server for web search through your own [SearXNG](https://github.com/searxng/searxng)
instance, for Claude Code, LibreChat and other MCP clients that need search without sending
queries to a third-party search API. SearXNG is the only requirement. Everything else layers on
top and is skipped cleanly when absent: a local reranker, a fetch cascade that returns full
page content, a shared cache, and an Ollama instance for query expansion and cited summaries.

```mermaid
flowchart LR
    client["MCP client"] --> mcp["searxng-mcp"]
    mcp --> searx["SearXNG"]
    searx --> rerank["Reranker<br/>(optional)"]
    rerank --> fetch["Fetch cascade<br/>fast paths → Firecrawl → Crawl4AI<br/>→ raw fetch → Wayback"]
    fetch --> llm["Ollama summary<br/>(optional)"]
    mcp <--> cache[("Valkey cache<br/>(optional)")]
```

The full cascade, with every fast path and fallback, is in
[Architecture](docs/architecture.md).

## Features

- `search` with local ML reranking; the CPU-only reranker ships in this repo as an image
- Full-page content through a cascade: Firecrawl, Crawl4AI, an in-process raw fetch with
  Readability, and opt-in challenge solving and Wayback Machine fallback
- A domain capability database that learns which fetch tier works for each domain and skips
  the ones that don't
- Fast paths for GitHub, `llms.txt` sites, local Kiwix archives, YouTube transcripts and Reddit
  threads
- `search_and_summarize`: cited summaries from Ollama, with an explicit marker when it falls
  back to raw pages
- `crawl_site`: a URL/title/snippet manifest of a site section, with page content cached for
  follow-up fetches
- A persistent cache (Valkey or Redis) shared across clients
- OpenTelemetry traces and metrics and NATS events, all off by default

Seven tools and two read-only MCP Resources in all: [Tools](docs/tools.md).

## Quickstart

With nothing but SearXNG running:

```bash
SEARXNG_URL=http://localhost:8081 \
  FIRECRAWL_ENABLED=false CACHE_URL= RERANKER_URL= \
  npx @tadmstr/searxng-mcp
```

Or the recommended starting point, SearXNG plus a cache and Crawl4AI, from the
[compose ladder](docs/deployment.md#the-compose-ladder):

```bash
cd examples
export SEARXNG_SECRET=$(openssl rand -hex 32)
docker compose -f compose.crawl4ai.yml up -d
```

What each setup can and can't do, the startup capability line, the container image and the
companion images are in [Deployment](docs/deployment.md). Client recipes for Claude Code,
Claude Desktop and LibreChat are there too.

## Configuration

Required to start:

| Variable | Purpose |
|---|---|
| `SEARXNG_URL` | Your SearXNG instance. Its `settings.yml` must enable the `json` output format ([how](docs/configuration.md#searxng)) |

Every other variable is optional and is listed in [Configuration](docs/configuration.md), with
the setup for each backing service.

## Non-goals

- **No hosted search or LLM service of its own.** Queries go to the SearXNG you point it at,
  and summaries come from the Ollama you point it at. Search, reranking, page rendering and
  summarising all run on services you deploy; the Wayback Machine fallback is opt-in.
- **Not a SearXNG distribution.** It doesn't install or tune SearXNG. The compose examples
  include one to get you started.
- **Not a bulk scraper.** `crawl_site` returns at most 100 pages, and robots.txt is checked
  before the fetch tiers run.

Alternatives: most SearXNG MCP servers wrap the search endpoint and stop there; see the
[comparison](docs/comparison.md).

## Documentation

| Page | What's in it |
|---|---|
| [Deployment](docs/deployment.md) | Minimal run, the compose ladder, npm, container and companion images, MCP client recipes, transports, HTTP auth |
| [Configuration](docs/configuration.md) | Every environment variable, and setup for each optional backing service |
| [Tools](docs/tools.md) | Per-tool parameter reference, MCP Resources, GitHub URL handling |
| [Architecture](docs/architecture.md) | The fetch cascade, tier routing, the domain capability database, fast paths, observability |
| [Security](docs/security.md) | SSRF, redirects, transport exposure, bounded reads, credentials |
| [Comparison](docs/comparison.md) | How it differs from other SearXNG MCP servers |

Index: [docs/index.md](docs/index.md).

## Contributing / Security

Setup, tests and the PR process: [CONTRIBUTING.md](CONTRIBUTING.md).
Report a vulnerability privately, as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
