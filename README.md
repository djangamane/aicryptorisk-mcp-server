# AI Crypto Risk MCP Server

[![CI](https://github.com/djangamane/aicryptorisk-mcp-server/actions/workflows/ci.yml/badge.svg)](https://github.com/djangamane/aicryptorisk-mcp-server/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

An [MCP](https://modelcontextprotocol.io) server that gives an AI agent a risk check before it trades a token.
The agent sends a contract address; the server returns a risk score from 0 to 100, the red flags behind it
(honeypot, hidden owner, blacklist function, open mint, high tax, upgradeable proxy) and the positive signals.

Supported chains: Ethereum, BNB Smart Chain, Polygon, Arbitrum, Base, Solana.

```
You:    Check this token before I buy: 0xdAC17F958D2ee523a2206206994597C13D831ec7
Agent:  (calls analyze_crypto_risk) Risk score 12 of 100, low risk. Verified source, no mint function.
```

## Tools

| Tool | Input | What it does |
| --- | --- | --- |
| `analyze_crypto_risk` | `contract_address` (required), `chain` (default `ethereum`), `coin_name` | Scores one token contract. Read only. |
| `get_supported_chains` | none | Lists the six networks and their chain ids. Needs no key. |

Both tools carry MCP annotations (`readOnlyHint: true`), so clients can run them without a write confirmation.

## Install

Get an API key at <https://montecrypto.vercel.app/api-keys>. Then add the server to your MCP client.
Install from this repository. The older npm package (`@aicryptorisk/mcp-server` 1.1.1) points at a retired domain and no longer works.
For Claude Desktop, edit `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "aicryptorisk": {
      "command": "npx",
      "args": ["-y", "github:djangamane/aicryptorisk-mcp-server"],
      "env": { "AICRYPTORISK_API_KEY": "acr_your_key_here" }
    }
  }
}
```

For Claude Code: `claude mcp add aicryptorisk --env AICRYPTORISK_API_KEY=acr_your_key_here -- npx -y github:djangamane/aicryptorisk-mcp-server`

| Variable | Required | Purpose |
| --- | --- | --- |
| `AICRYPTORISK_API_KEY` | yes | Your key. Keys start with `acr_`. |
| `AICRYPTORISK_API_URL` | no | API base URL. Default `https://montecrypto.vercel.app`. |

## Design

```
MCP client  →(stdio)→  this server  →(HTTPS, X-API-Key)→  risk API  →  on-chain data and scoring
```

- **Thin client, server-side trust.** The API checks the key, the daily limit and usage. The client holds
  only the user's own key, never a database credential.
- **Fail before the network.** Bad chains, malformed addresses (EVM hex or Solana base58) and missing keys
  are rejected locally, with a message the model can act on.
- **Errors the model can use.** Expected failures (refused key, unknown token, API down, 30 second timeout)
  return as tool errors with a plain reason. Unexpected exceptions are logged to stderr and the model sees
  only a short message, so internals do not leak into the conversation.
- **stdout is the protocol.** All logging goes to stderr.
- **Testable core.** `src/risk.js` has no MCP imports and takes `fetch` as a parameter.

```
bin/aicryptorisk-mcp.js   stdio entry point
src/server.js             MCP tool definitions and dispatch
src/risk.js               validation and the API call
test/risk.test.js         unit tests with a fake fetch
test/server.test.js       end to end: a real MCP client over an in-memory transport
```

## Develop

```bash
npm install
npm test        # node --test, no network
```

Node 20 or later. CI runs the tests on Node 20, 22 and 24.

## Changes in 1.2.0

See [CHANGELOG.md](CHANGELOG.md). In short: the client no longer needs or accepts a database credential,
input is validated before any request, errors are clearer, and the `request_deep_research` tool was removed
because its endpoint needs a website login session that an MCP client cannot hold.

## Security

Report a vulnerability to info@diplomacy-ai.tech. Please do not open a public issue for it.

## License

MIT. See [LICENSE](LICENSE).
