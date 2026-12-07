import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { CHAINS, UserError, analyzeToken, supportedChains } from "./risk.js";

export const VERSION = "1.2.0";

export const TOOLS = [
  {
    name: "analyze_crypto_risk",
    description:
      "Score a token contract for scam indicators before trading. Returns a risk score from 0 to 100 " +
      "(higher is riskier), a risk level, red flags such as honeypot, hidden owner, blacklist, mint or high tax, " +
      "and positive signals. Supports Ethereum, BNB Smart Chain, Polygon, Arbitrum, Base and Solana.",
    inputSchema: {
      type: "object",
      properties: {
        contract_address: { type: "string", description: "Token contract address (0x... on EVM chains, base58 on Solana)." },
        chain: { type: "string", enum: Object.keys(CHAINS), default: "ethereum", description: "Blockchain network." },
        coin_name: { type: "string", description: "Optional token name, for context in the report." },
      },
      required: ["contract_address"],
      additionalProperties: false,
    },
    annotations: { title: "Analyze crypto risk", readOnlyHint: true, openWorldHint: true },
  },
  {
    name: "get_supported_chains",
    description: "List the blockchain networks that analyze_crypto_risk supports.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { title: "Supported chains", readOnlyHint: true, openWorldHint: false },
  },
];

const asText = (value, isError = false) => ({
  content: [{ type: "text", text: JSON.stringify(value, null, 2) }],
  ...(isError ? { isError: true } : {}),
});

/** Build the MCP server. `options` is passed to analyzeToken (apiKey, baseUrl, fetchImpl, timeoutMs). */
export function createServer(options = {}) {
  const server = new Server({ name: "aicryptorisk", version: VERSION }, { capabilities: { tools: {} } });

  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args = {} } = request.params;
    try {
      switch (name) {
        case "analyze_crypto_risk":
          return asText(
            await analyzeToken(
              { contractAddress: args.contract_address, chain: args.chain, coinName: args.coin_name },
              options,
            ),
          );
        case "get_supported_chains":
          return asText(supportedChains());
        default:
          return asText({ error: `Unknown tool: ${name}` }, true);
      }
    } catch (err) {
      // Expected problems (bad input, refused key, API down) go back to the model as a tool error.
      // Anything else is a bug: log it for the operator, and give the model a short message.
      if (!(err instanceof UserError)) console.error("[aicryptorisk] unexpected error:", err);
      return asText({ error: err instanceof UserError ? err.message : "Internal error in the MCP server." }, true);
    }
  });

  return server;
}
