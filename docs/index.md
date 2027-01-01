# searxng-mcp documentation

The [README](../README.md) covers what searxng-mcp is and how to get it running. Everything
past that point lives here.

| Document | What is in it |
|----------|---------------|
| [Examples](../examples/) | The four-rung Docker Compose ladder — `compose.minimal.yml` → `compose.crawl4ai.yml` → `compose.reranker.yml` → `compose.full.yml`, each a strict superset of the one above it. Start at the rung matching what you're willing to run. |
| [Configuration](configuration.md) | Every environment variable, and the setup for each optional backing service (SearXNG, reranker, Firecrawl, Crawl4AI, Kiwix, Hister, Valkey, Ollama). |
| [Tools](tools.md) | Full per-tool parameter reference for all seven MCP tools, the two MCP Resources, and GitHub URL handling. |
| [Deployment](deployment.md) | The SearXNG-only minimal run, the compose ladder, companion images, install from npm or source, stdio and HTTP transports, HTTP authentication, and MCP client recipes for Claude Code, Claude Desktop and LibreChat. |
| [Architecture](architecture.md) | The fetch cascade and tier semantics, adblocking, data-driven tier routing, the domain capability database, every fast path, resilience, and observability. |
| [Reranker](../docker/reranker/README.md) | The bundled CPU-only reranking service: the `/v1/rerank` contract, the model, why it is baked into the image, and how to run or pull it. |
| [Comparison](comparison.md) | How searxng-mcp differs from other SearXNG MCP servers, dated. |
| [Security](security.md) | SSRF handling, redirect protection, transport exposure, bounded reads, dependency auditing, credential handling and input validation. Vulnerability reporting is in [`SECURITY.md`](../SECURITY.md). |

## Where to start

- **Running it for the first time:** the README's Quickstart, then [Deployment](deployment.md) and [Configuration](configuration.md).
- **Wiring it into a client:** [Deployment](deployment.md).
- **Working out why a fetch returned what it did:** [Architecture](architecture.md) — the tier
  cascade and the domain capability database are the two things that decide it.
- **Reviewing it before deploying:** [Security](security.md).
