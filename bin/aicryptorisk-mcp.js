#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer } from "../src/server.js";

const server = createServer({
  apiKey: process.env.AICRYPTORISK_API_KEY,
  baseUrl: process.env.AICRYPTORISK_API_URL || undefined,
});

// stdout carries the MCP protocol, so all logging goes to stderr.
if (!process.env.AICRYPTORISK_API_KEY) {
  console.error("[aicryptorisk] AICRYPTORISK_API_KEY is not set; analyze_crypto_risk will return an error until it is.");
}

server.connect(new StdioServerTransport()).catch((err) => {
  console.error("[aicryptorisk] failed to start:", err);
  process.exit(1);
});
