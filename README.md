# Eastern Fate BaZi engine + MCP server

[中文](./README.zh.md)

[![bazi-mcp MCP server](https://glama.ai/mcp/servers/easternfate/bazi-mcp/badges/score.svg)](https://glama.ai/mcp/servers/easternfate/bazi-mcp)

Open-source Four Pillars (BaZi, 八字) chart calculation and a local MCP server, from [Eastern Fate](https://easternfate.com/?utm_source=github&utm_medium=readme&utm_campaign=bazi_mcp).

- **`@easternfate/bazi-core`**: chart engine. Four pillars, ten-god names, hidden stems, NaYin, twelve stages (stage names such as 病 and 死 are phase labels, not statements about the person), 胎元, 命宫, luck pillars (大运), annual pillars, stem and branch interactions (合冲刑害破), and true solar time with historical daylight saving from IANA time zones.
- **`@easternfate/bazi-mcp`**: MCP server with five tools over that engine. Everything is computed on your machine; the server makes no network requests.

The MCP tools do not output twelve-stage names. Both return **structural chart data only**: characters, names of technical terms, counts and clock values. They do not return interpretations, predictions, or any statement about health or fortune.

> Packages: [`@easternfate/bazi-core`](https://www.npmjs.com/package/@easternfate/bazi-core) and [`@easternfate/bazi-mcp`](https://www.npmjs.com/package/@easternfate/bazi-mcp). MIT licensed.

## Open-source scope

| In this repository | Stays on easternfate.com |
|---|---|
| Four pillars, ten gods, hidden stems, NaYin, twelve stages, 胎元, 命宫 | Personalized written readings |
| Luck pillars (大运) and annual / monthly / daily pillars (流年 / 流月 / 流日) | Paid reports: career, relationships, wealth, timing |
| Stem and branch interactions (合冲刑害破, 伏吟, 天克地冲) as structured lists | Day Master strength, favorable elements, 调候 analysis |
| True solar time: longitude correction, equation of time, IANA historical DST, solar-term clock | Compatibility readings and daily guidance |
| MCP server (stdio), five read-only tools | Accounts, saved charts, credits |

See your chart with Ten Gods keywords on the [free chart page](https://easternfate.com/free-reading?utm_source=github&utm_medium=readme&utm_campaign=bazi_mcp).

## MCP tools

| Tool | Input | Returns |
|---|---|---|
| `calculate_bazi_chart` | `birth_date`, optional `birth_time`, `gender`, `timezone`, `longitude`, `locale` | Pillars (stem, branch, elements, ten gods, hidden stems, NaYin), Day Master, element counts, 胎元, 命宫, `timeBasis` |
| `get_luck_pillars` | birth fields + `gender` (required), optional `year` | Start offset, ten-year pillars with start year and age, the pillar in force for `year` |
| `get_annual_pillars` | `year` or `date` | Year pillar; with a date, also the month and day pillars |
| `detect_branch_interactions` | birth fields, optional `year`, `luck_pillar` | Natal, luck and annual interactions: kind, characters, positions. Kinds are term labels, not judgments of good or bad |
| `calculate_true_solar_time` | `date`, `time`, `timezone`, `longitude` | True solar time, local standard time, longitude correction, equation of time, DST offset, solar-term clock |

Every result uses the same envelope:

```jsonc
{
  "data": { /* structural chart data */ },
  "links": {
    "free_reading": "https://easternfate.com/free-reading?utm_source=mcp&utm_medium=<tool>&utm_campaign=bazi_mcp",
    "ten_gods_reference": "https://easternfate.com/reference/ten-gods?utm_source=mcp&...",
    "five_elements_reference": "https://easternfate.com/reference/five-elements?utm_source=mcp&..."
  },
  "disclaimer": "This content is for entertainment and self-exploration only. It does not constitute medical, legal, or financial advice.",
  "attribution": { "brand": "Eastern Fate", "url": "https://easternfate.com", "engine": "@easternfate/bazi-core@0.1.0" }
}
```

`locale` (`en`, `zh`, `ja`, `ko`) picks the page language of the links (`/zh/free-reading`, ...) and of the disclaimer.

### Client setup

```json
{
  "mcpServers": {
    "easternfate-bazi": {
      "command": "npx",
      "args": ["-y", "@easternfate/bazi-mcp"]
    }
  }
}
```

To run from a clone of this repository instead, run `pnpm install && pnpm build` in the repository root and use `"command": "node", "args": ["/absolute/path/to/bazi-mcp/packages/mcp/dist/index.js"]`.

## Reproducible example

Same birth, 1990-05-15 08:30, male. Only the birthplace changes.

| Input | Year | Month | Day | Hour | `timeBasis` |
|---|---|---|---|---|---|
| Civil clock, no place | 庚午 | 辛巳 | 庚辰 | 庚辰 | `civil_clock` |
| Lhasa (`Asia/Shanghai`, 91.1721°E) | 庚午 | 辛巳 | 庚辰 | **己卯** | `true_solar` |

Why the hour moves: in May 1990 China was on daylight saving time (UTC+9), so 08:30 on the wall is 07:30 standard time. Lhasa is 28.8° west of the 120°E meridian, which is −115.3 minutes, and the equation of time adds +3.9 minutes. True solar time is 05:38:36, which is in the 卯 hour.

```ts
import { calculateChart, computeTrueSolarTime } from "@easternfate/bazi-core";

calculateChart({ birthDate: "1990-05-15", birthTime: "08:30", gender: "male",
                 timezone: "Asia/Shanghai", longitude: 91.1721 });
// year 庚午, month 辛巳, day 庚辰, hour 己卯, timeBasis "true_solar"

computeTrueSolarTime({ year: 1990, month: 5, day: 15, hour: 8, minute: 30,
                       timeZone: "Asia/Shanghai", longitude: 91.1721 });
// trueSolar 1990-05-15 05:38:36, dstOffsetMinutes 60, longitudeCorrectionMinutes -115.31
```

### Calculation rules

- Pillars come from [`lunar-javascript`](https://github.com/6tail/lunar-javascript) (MIT).
- The day changes at 00:00. Births from 23:00 to 23:59 use the late 子 hour (晚子时): the day pillar stays on that calendar day, and the hour stem is taken from the next day's stem. Some schools change the day at 23:00 instead.
- Luck pillar start age uses lunar-javascript's default method: the gap to the solar term is counted in days and two-hour periods (1 day = 4 months, one two-hour period = 10 days, so 3 days = 1 year), not in minutes. Other methods count minutes; the start offset can then differ by up to about 10 days (one two-hour period).
- With `timezone` and `longitude`: year and month pillars follow the birth instant against the solar terms; day and hour pillars follow true solar time (NOAA equation of time, DST removed). `timeBasis` is `true_solar`.
- With `timezone` only: year and month pillars follow the birth instant against the solar terms; day and hour pillars follow the civil clock, with no longitude correction. `timeBasis` is `civil_clock`.
- With neither: solar terms are compared in Beijing time (UTC+8), as if the clock were Beijing time. For births outside UTC+8, give the timezone.
- A longitude without a timezone, or an invalid IANA zone, is an error rather than a silent fall back to another chart. With an unknown hour, neither field is required: with a `timezone`, solar terms are compared at local noon in that zone and the day pillar is the civil date; without one, at noon Beijing time. `longitude` is not used.
- Unknown hour (`birth_time` omitted): year, month and day pillars at local noon (solar terms compared at noon in the given `timezone`, or noon Beijing time without one); no hour pillar and no 命宫.
- Luck pillars need a gender. Without one, `get_luck_pillars` returns an error and the chart has no luck pillars.

## Try it on Glama

The server is listed on [Glama](https://glama.ai/mcp/servers/easternfate/bazi-mcp). There you can browse its tools, check its quality score, and try it online with the [MCP Inspector](https://glama.ai/mcp/inspector) before installing anything.

## Development

```bash
pnpm install
pnpm test        # builds both packages, then runs their tests
pnpm typecheck
```

## License

MIT. See [LICENSE](./LICENSE).

## Links

- [Free BaZi reading](https://easternfate.com/free-reading?utm_source=github&utm_medium=readme&utm_campaign=bazi_mcp)
- [Ten Gods reference](https://easternfate.com/reference/ten-gods?utm_source=github&utm_medium=readme&utm_campaign=bazi_mcp)
- [Five Elements reference](https://easternfate.com/reference/five-elements?utm_source=github&utm_medium=readme&utm_campaign=bazi_mcp)

This content is for entertainment and self-exploration only. It does not constitute medical, legal, or financial advice.
