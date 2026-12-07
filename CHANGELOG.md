# Changelog

## 1.2.0 (install from GitHub)

- The client no longer reads `SUPABASE_URL` or `SUPABASE_SERVICE_ROLE_KEY`. Key checks, limits and usage
  tracking happen on the API, which already enforced them; the client copy was redundant and asked users
  for a credential they should never hold.
- Removed `request_deep_research`. Its endpoint authenticates with a website login session, which an MCP
  client does not have, so every call failed with 401.
- Validate chain, address format (EVM and Solana) and key prefix before any request.
- 30 second request timeout; clear messages for refused keys, unknown tokens and network failures.
- Unexpected errors are logged to stderr and not shown to the model.
- Default API URL is now `https://montecrypto.vercel.app`; override with `AICRYPTORISK_API_URL`.
- Tool annotations (`readOnlyHint`), strict input schemas, Node 20+.
- Tests: unit tests and an end to end MCP client test; CI on Node 20, 22 and 24.

## 1.1.1

Last version published to npm, from the original application repository. It calls aicryptorisk.com, which has lapsed, so it no longer works.
