// Pure logic for the AI Crypto Risk MCP server: input checks and the API call.
// No MCP imports here, so every function can be tested on its own.

// The aicryptorisk.com domain lapsed in Sep 2026; the service runs on its Vercel address.
// Override with AICRYPTORISK_API_URL.
export const DEFAULT_API_BASE_URL = "https://montecrypto.vercel.app";
export const DEFAULT_TIMEOUT_MS = 30_000;

export const CHAINS = Object.freeze({
  ethereum: { chainId: "1", name: "Ethereum Mainnet", family: "evm" },
  bsc: { chainId: "56", name: "BNB Smart Chain", family: "evm" },
  polygon: { chainId: "137", name: "Polygon", family: "evm" },
  arbitrum: { chainId: "42161", name: "Arbitrum One", family: "evm" },
  base: { chainId: "8453", name: "Base", family: "evm" },
  solana: { chainId: "solana", name: "Solana", family: "solana" },
});

const EVM_ADDRESS = /^0x[0-9a-fA-F]{40}$/;
// Base58 alphabet (no 0, O, I, l); Solana public keys are 32 to 44 characters.
const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/** An error the caller should show to the user as is. */
export class UserError extends Error {}

export function resolveChain(chain = "ethereum") {
  const key = String(chain).trim().toLowerCase();
  const found = CHAINS[key];
  if (!found) {
    throw new UserError(`Unsupported chain "${chain}". Supported: ${Object.keys(CHAINS).join(", ")}.`);
  }
  return { key, ...found };
}

export function validateAddress(address, chain) {
  const value = String(address ?? "").trim();
  if (!value) throw new UserError("contract_address is required.");
  const pattern = chain.family === "evm" ? EVM_ADDRESS : SOLANA_ADDRESS;
  if (!pattern.test(value)) {
    const expected = chain.family === "evm" ? "0x followed by 40 hex characters" : "a base58 Solana address";
    throw new UserError(`"${value}" is not a valid ${chain.name} address (expected ${expected}).`);
  }
  return value;
}

export function validateApiKey(apiKey) {
  if (!apiKey) {
    throw new UserError(`AICRYPTORISK_API_KEY is not set. Get a key at ${DEFAULT_API_BASE_URL}/api-keys.`);
  }
  if (!apiKey.startsWith("acr_")) {
    throw new UserError('AICRYPTORISK_API_KEY looks wrong: keys start with "acr_".');
  }
  return apiKey;
}

/**
 * Ask the AI Crypto Risk API to score one token.
 * The API checks the key, the daily limit and the usage count on the server.
 */
export async function analyzeToken(
  { contractAddress, chain = "ethereum", coinName },
  { apiKey, baseUrl = DEFAULT_API_BASE_URL, fetchImpl = globalThis.fetch, timeoutMs = DEFAULT_TIMEOUT_MS } = {},
) {
  const key = validateApiKey(apiKey);
  const resolved = resolveChain(chain);
  const address = validateAddress(contractAddress, resolved);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response;
  try {
    response = await fetchImpl(`${baseUrl.replace(/\/+$/, "")}/api/scam-likely/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-API-Key": key },
      body: JSON.stringify({ contractAddress: address, chainId: resolved.chainId, coinName: coinName || undefined }),
      signal: controller.signal,
    });
  } catch (err) {
    if (err?.name === "AbortError") throw new UserError(`The risk API did not answer within ${timeoutMs / 1000} seconds.`);
    throw new UserError(`Could not reach the risk API: ${err?.message ?? err}`);
  } finally {
    clearTimeout(timer);
  }

  const text = await response.text();
  let body;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = { raw: text.slice(0, 500) };
  }

  if (!response.ok) {
    const reason = body?.error || body?.message || response.statusText || "unknown error";
    if (response.status === 401) throw new UserError(`The API refused the key: ${reason}`);
    if (response.status === 404) throw new UserError(`No data for this token: ${reason}`);
    throw new UserError(`Risk API error ${response.status}: ${reason}`);
  }
  return { chain: resolved.key, contract_address: address, ...body };
}

export function supportedChains() {
  return {
    chains: Object.keys(CHAINS),
    details: Object.fromEntries(Object.entries(CHAINS).map(([k, v]) => [k, { chainId: v.chainId, name: v.name }])),
  };
}
