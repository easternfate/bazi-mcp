/**
 * MCP server wiring: zod input schemas and tool registration over stdio-agnostic McpServer.
 * All results are local calculations; this server makes no network requests.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { LOCALES } from "./envelope.js";
import {
  calculateBaziChartTool,
  calculateTrueSolarTimeTool,
  detectBranchInteractionsTool,
  getAnnualPillarsTool,
  getLuckPillarsTool,
  TOOL_DEFINITIONS,
  type ToolResult,
} from "./tools.js";

export const SERVER_NAME = "easternfate-bazi";
export const SERVER_VERSION = "0.1.0";

const locale = z
  .enum(LOCALES)
  .optional()
  .describe("Language for links and the disclaimer: en (default), zh, ja, ko.");

const birthShape = {
  birth_date: z.string().describe("Civil birth date, YYYY-MM-DD (1900–2100)."),
  birth_time: z
    .string()
    .nullable()
    .optional()
    .describe("Civil birth time, HH:MM or HH:MM:SS (24h). Omit or null when the hour is unknown."),
  gender: z.enum(["male", "female"]).nullable().optional().describe("Needed for luck pillars (大运)."),
  timezone: z
    .string()
    .nullable()
    .optional()
    .describe("IANA time zone of the birth clock, e.g. Asia/Shanghai. Without it, solar terms are compared in Beijing time (UTC+8); give it for births outside UTC+8. With longitude, enables true solar time."),
  longitude: z
    .number()
    .min(-180)
    .max(180)
    .nullable()
    .optional()
    .describe("Birthplace longitude in degrees, east positive. Requires timezone."),
  locale,
};

const year = z.number().int().min(1900).max(2100);

const ANNOTATIONS = { readOnlyHint: true, idempotentHint: true, openWorldHint: false } as const;

function respond(outcome: ToolResult<unknown>) {
  if (!outcome.ok) {
    return { content: [{ type: "text" as const, text: outcome.error }], isError: true };
  }
  return {
    content: [{ type: "text" as const, text: JSON.stringify(outcome.result, null, 2) }],
    structuredContent: outcome.result as unknown as Record<string, unknown>,
  };
}

export function createServer(): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });

  server.registerTool(
    "calculate_bazi_chart",
    { ...TOOL_DEFINITIONS.calculate_bazi_chart, inputSchema: birthShape, annotations: ANNOTATIONS },
    async (args) => respond(calculateBaziChartTool(args)),
  );

  server.registerTool(
    "get_luck_pillars",
    {
      ...TOOL_DEFINITIONS.get_luck_pillars,
      inputSchema: {
        ...birthShape,
        gender: z.enum(["male", "female"]).describe("Required: luck pillars run forward or backward by gender."),
        year: year.optional().describe("Return the luck pillar in force in this calendar year."),
      },
      annotations: ANNOTATIONS,
    },
    async (args) => respond(getLuckPillarsTool(args)),
  );

  server.registerTool(
    "get_annual_pillars",
    {
      ...TOOL_DEFINITIONS.get_annual_pillars,
      inputSchema: {
        year: year.optional().describe("Calendar year for the year pillar (流年)."),
        date: z.string().optional().describe("Civil date YYYY-MM-DD for year, month and day pillars."),
        locale,
      },
      annotations: ANNOTATIONS,
    },
    async (args) => respond(getAnnualPillarsTool(args)),
  );

  server.registerTool(
    "detect_branch_interactions",
    {
      ...TOOL_DEFINITIONS.detect_branch_interactions,
      inputSchema: {
        ...birthShape,
        year: year.optional().describe("Add this year's pillar (流年) and, with gender, its luck pillar."),
        luck_pillar: z
          .string()
          .optional()
          .describe("Luck pillar stem-branch, e.g. 乙酉. Overrides the one derived from year and gender."),
      },
      annotations: ANNOTATIONS,
    },
    async (args) => respond(detectBranchInteractionsTool(args)),
  );

  server.registerTool(
    "calculate_true_solar_time",
    {
      ...TOOL_DEFINITIONS.calculate_true_solar_time,
      inputSchema: {
        date: z.string().describe("Civil date YYYY-MM-DD."),
        time: z.string().describe("Civil time HH:MM or HH:MM:SS (24h)."),
        timezone: z.string().describe("IANA time zone, e.g. Asia/Tokyo."),
        longitude: z.number().min(-180).max(180).describe("Degrees, east positive."),
        locale,
      },
      annotations: ANNOTATIONS,
    },
    async (args) => respond(calculateTrueSolarTimeTool(args)),
  );

  return server;
}
