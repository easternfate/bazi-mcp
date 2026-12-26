import assert from "node:assert/strict";
import test from "node:test";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

import { createServer } from "../src/server.js";
import { TOOL_NAMES } from "../src/tools.js";

async function connect() {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = createServer();
  await server.connect(serverTransport);
  const client = new Client({ name: "test", version: "0.0.0" });
  await client.connect(clientTransport);
  return { client, server };
}

test("server lists the five read-only tools", async () => {
  const { client, server } = await connect();
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((tool) => tool.name).sort(), [...TOOL_NAMES].sort());
  for (const tool of tools) {
    assert.equal(tool.annotations?.readOnlyHint, true);
    assert.equal(tool.annotations?.openWorldHint, false);
    assert.match(tool.description ?? "", /structural chart data only/);
  }
  await server.close();
});

test("tool calls return the envelope as structured content and JSON text", async () => {
  const { client, server } = await connect();
  const result = await client.callTool({
    name: "calculate_bazi_chart",
    arguments: { birth_date: "1990-05-15", birth_time: "08:30", gender: "male", locale: "zh" },
  });
  assert.notEqual(result.isError, true);
  const structured = result.structuredContent as { links: { free_reading: string }; disclaimer: string };
  assert.ok(structured.links.free_reading.startsWith("https://easternfate.com/zh/free-reading?utm_source=mcp"));
  const content = result.content as Array<{ type: string; text: string }>;
  assert.deepEqual(JSON.parse(content[0].text), structured);
  await server.close();
});

test("bad input comes back as a tool error", async () => {
  const { client, server } = await connect();
  const result = await client.callTool({
    name: "get_luck_pillars",
    arguments: { birth_date: "1990-02-30", birth_time: "08:30", gender: "male" },
  });
  assert.equal(result.isError, true);
  await server.close();
});

test("server and engine versions match the package manifests", async () => {
  const { readFile } = await import("node:fs/promises");
  const { ENGINE } = await import("../src/envelope.js");
  const { SERVER_VERSION } = await import("../src/server.js");
  const read = async (file: string) =>
    JSON.parse(await readFile(new URL(file, import.meta.url), "utf8")) as { name: string; version: string };
  const core = await read("../../bazi-core/package.json");
  const mcp = await read("../package.json");
  const serverJson = JSON.parse(await readFile(new URL("../server.json", import.meta.url), "utf8")) as {
    version: string;
    packages: Array<{ identifier: string; version: string }>;
  };
  assert.equal(ENGINE, `${core.name}@${core.version}`);
  assert.equal(SERVER_VERSION, mcp.version);
  assert.equal(serverJson.version, mcp.version);
  assert.deepEqual(serverJson.packages.map((p) => [p.identifier, p.version]), [[mcp.name, mcp.version]]);
});

test("registry name matches mcpName and the public repository", async () => {
  const { readFile } = await import("node:fs/promises");
  const mcp = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8")) as { mcpName: string };
  const serverJson = JSON.parse(await readFile(new URL("../server.json", import.meta.url), "utf8")) as {
    $schema: string;
    name: string;
    description: string;
    repository: { url: string; source: string; subfolder: string };
  };
  // Registry ownership check: package.json mcpName must equal server.json name.
  assert.equal(mcp.mcpName, serverJson.name);
  assert.equal(serverJson.name, "io.github.easternfate/bazi-mcp");
  assert.equal(serverJson.$schema, "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json");
  assert.deepEqual(serverJson.repository, {
    url: "https://github.com/easternfate/bazi-mcp",
    source: "github",
    subfolder: "packages/mcp",
  });
  assert.ok(serverJson.description.length <= 100);
});
