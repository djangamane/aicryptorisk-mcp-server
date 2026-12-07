import { test } from "node:test";
import assert from "node:assert/strict";
import { UserError, analyzeToken, resolveChain, supportedChains, validateAddress, validateApiKey } from "../src/risk.js";

const USDT = "0xdAC17F958D2ee523a2206206994597C13D831ec7";
const SOL_USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const KEY = "acr_test_key";

function fakeFetch(status, body, calls = []) {
  return async (url, init) => {
    calls.push({ url, init });
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
  };
}

test("resolveChain accepts names in any case and defaults to ethereum", () => {
  assert.equal(resolveChain().chainId, "1");
  assert.equal(resolveChain(" Base ").chainId, "8453");
  assert.throws(() => resolveChain("dogechain"), UserError);
});

test("validateAddress checks the format for the chain family", () => {
  assert.equal(validateAddress(` ${USDT} `, resolveChain("ethereum")), USDT);
  assert.equal(validateAddress(SOL_USDC, resolveChain("solana")), SOL_USDC);
  assert.throws(() => validateAddress("0x123", resolveChain("ethereum")), /not a valid Ethereum Mainnet address/);
  assert.throws(() => validateAddress(USDT, resolveChain("solana")), UserError);
  assert.throws(() => validateAddress("", resolveChain("bsc")), /required/);
});

test("validateApiKey requires an acr_ key", () => {
  assert.equal(validateApiKey(KEY), KEY);
  assert.throws(() => validateApiKey(undefined), /not set/);
  assert.throws(() => validateApiKey("sk-something"), /start with "acr_"/);
});

test("analyzeToken sends the key and the chain id, and returns the API body", async () => {
  const calls = [];
  const result = await analyzeToken(
    { contractAddress: USDT, chain: "polygon", coinName: "Tether" },
    { apiKey: KEY, baseUrl: "https://api.example/", fetchImpl: fakeFetch(200, { riskScore: 12, riskLevel: "Low" }, calls) },
  );
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.example/api/scam-likely/mcp");
  assert.equal(calls[0].init.headers["X-API-Key"], KEY);
  assert.deepEqual(JSON.parse(calls[0].init.body), { contractAddress: USDT, chainId: "137", coinName: "Tether" });
  assert.deepEqual(result, { chain: "polygon", contract_address: USDT, riskScore: 12, riskLevel: "Low" });
});

test("analyzeToken does not call the API when input is invalid", async () => {
  const calls = [];
  const opts = { apiKey: KEY, fetchImpl: fakeFetch(200, {}, calls) };
  await assert.rejects(analyzeToken({ contractAddress: "nope" }, opts), UserError);
  await assert.rejects(analyzeToken({ contractAddress: USDT }, { ...opts, apiKey: "" }), UserError);
  assert.equal(calls.length, 0);
});

test("analyzeToken turns API failures into clear errors", async () => {
  const run = (status, body) => analyzeToken({ contractAddress: USDT }, { apiKey: KEY, fetchImpl: fakeFetch(status, body) });
  await assert.rejects(run(401, { error: "Daily limit reached (10 calls)." }), /refused the key: Daily limit reached/);
  await assert.rejects(run(404, { error: "Token not found" }), /No data for this token/);
  await assert.rejects(run(502, "<html>Bad gateway</html>"), /Risk API error 502/);
});

test("analyzeToken reports network failures and timeouts", async () => {
  const down = async () => { throw new TypeError("fetch failed"); };
  await assert.rejects(analyzeToken({ contractAddress: USDT }, { apiKey: KEY, fetchImpl: down }), /Could not reach the risk API: fetch failed/);

  const hang = (_url, init) => new Promise((_, reject) => {
    init.signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })));
  });
  await assert.rejects(
    analyzeToken({ contractAddress: USDT }, { apiKey: KEY, fetchImpl: hang, timeoutMs: 20 }),
    /did not answer within 0.02 seconds/,
  );
});

test("supportedChains lists all six networks", () => {
  const { chains, details } = supportedChains();
  assert.deepEqual(chains, ["ethereum", "bsc", "polygon", "arbitrum", "base", "solana"]);
  assert.equal(details.arbitrum.chainId, "42161");
});
