// End to end over the MCP protocol: a real client talks to the server through an in-memory transport.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "../src/server.js";

const USDT = "0xdAC17F958D2ee523a2206206994597C13D831ec7";

async function connect(options) {
  const server = createServer(options);
  const client = new Client({ name: "test-client", version: "0.0.0" });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  return client;
}

const parse = (result) => JSON.parse(result.content[0].text);

test("lists exactly the two tools, with input schemas", async () => {
  const client = await connect({});
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name), ["analyze_crypto_risk", "get_supported_chains"]);
  assert.deepEqual(tools[0].inputSchema.required, ["contract_address"]);
  assert.equal(tools[0].annotations.readOnlyHint, true);
});

test("analyze_crypto_risk returns the API result as text content", async () => {
  const fetchImpl = async () => new Response(JSON.stringify({ riskScore: 89, riskLevel: "Critical" }), { status: 200 });
  const client = await connect({ apiKey: "acr_test", fetchImpl });
  const result = await client.callTool({ name: "analyze_crypto_risk", arguments: { contract_address: USDT } });
  assert.equal(result.isError, undefined);
  assert.equal(parse(result).riskScore, 89);
  assert.equal(parse(result).chain, "ethereum");
});

test("bad input comes back as a tool error, not a protocol failure", async () => {
  const client = await connect({ apiKey: "acr_test", fetchImpl: async () => assert.fail("API must not be called") });
  const result = await client.callTool({ name: "analyze_crypto_risk", arguments: { contract_address: "0xabc" } });
  assert.equal(result.isError, true);
  assert.match(parse(result).error, /not a valid Ethereum Mainnet address/);
});

test("a missing API key is reported to the model", async () => {
  const client = await connect({});
  const result = await client.callTool({ name: "analyze_crypto_risk", arguments: { contract_address: USDT } });
  assert.equal(result.isError, true);
  assert.match(parse(result).error, /AICRYPTORISK_API_KEY is not set/);
});

test("unexpected bugs are hidden from the model behind a short message", async () => {
  const fetchImpl = async () => ({ ok: true, status: 200, text: async () => { throw new RangeError("boom"); } });
  const original = console.error;
  console.error = () => {};
  try {
    const client = await connect({ apiKey: "acr_test", fetchImpl });
    const result = await client.callTool({ name: "analyze_crypto_risk", arguments: { contract_address: USDT } });
    assert.equal(result.isError, true);
    assert.equal(parse(result).error, "Internal error in the MCP server.");
  } finally {
    console.error = original;
  }
});

test("get_supported_chains needs no key", async () => {
  const client = await connect({});
  const result = await client.callTool({ name: "get_supported_chains", arguments: {} });
  assert.equal(parse(result).chains.length, 6);
});

test("unknown tools return an error", async () => {
  const client = await connect({});
  const result = await client.callTool({ name: "request_deep_research", arguments: {} });
  assert.equal(result.isError, true);
});
