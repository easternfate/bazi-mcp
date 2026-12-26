# Eastern Fate 八字排盘引擎 + MCP 服务

[English](./README.md)

[![bazi-mcp MCP server](https://glama.ai/mcp/servers/easternfate/bazi-mcp/badges/score.svg)](https://glama.ai/mcp/servers/easternfate/bazi-mcp)

来自 [Eastern Fate](https://easternfate.com/zh?utm_source=github&utm_medium=readme&utm_campaign=bazi_mcp) 的开源八字（四柱）排盘引擎和本地 MCP 服务。

- **`@easternfate/bazi-core`**：排盘引擎。四柱、十神、藏干、纳音、十二长生（病、死等是阶段名称，与健康无关）、胎元、命宫、大运、流年流月流日、干支合冲刑害破，以及真太阳时（按 IANA 时区处理历史夏令时）。
- **`@easternfate/bazi-mcp`**：基于该引擎的 MCP 服务，5 个工具。全部在本机计算，不发任何网络请求。

MCP 工具不输出十二长生。两者都**只输出盘面结构数据**：干支、术语名称、计数和时间值。不输出解读、预测，也不输出任何关于健康或吉凶的说法。

> npm 包：[`@easternfate/bazi-core`](https://www.npmjs.com/package/@easternfate/bazi-core) 和 [`@easternfate/bazi-mcp`](https://www.npmjs.com/package/@easternfate/bazi-mcp)。MIT 许可证。

## 开源范围

| 本仓库里有 | 留在 easternfate.com |
|---|---|
| 四柱、十神、藏干、纳音、十二长生、胎元、命宫 | 个性化的文字解读 |
| 大运、流年 / 流月 / 流日 | 付费报告：事业、感情、财运、时机 |
| 干支合冲刑害破、伏吟、天克地冲（结构化列表） | 身强弱、喜用神、调候分析 |
| 真太阳时：经度修正、均时差、IANA 历史夏令时、节气比较用的北京时间 | 合婚解读、每日指引 |
| MCP 服务（stdio），5 个只读工具 | 账户、存盘、积分 |

在[免费排盘页](https://easternfate.com/zh/free-reading?utm_source=github&utm_medium=readme&utm_campaign=bazi_mcp)查看命盘和十神关键词。

## MCP 工具

| 工具 | 输入 | 输出 |
|---|---|---|
| `calculate_bazi_chart` | `birth_date`，可选 `birth_time`、`gender`、`timezone`、`longitude`、`locale` | 各柱（干支、五行、十神、藏干、纳音）、日主、五行计数、胎元、命宫、`timeBasis` |
| `get_luck_pillars` | 出生信息 + `gender`（必填），可选 `year` | 起运时间、各步大运的起始年和起始岁、`year` 所在的大运 |
| `get_annual_pillars` | `year` 或 `date` | 流年干支；给日期时另含流月、流日 |
| `detect_branch_interactions` | 出生信息，可选 `year`、`luck_pillar` | 原局、大运、流年的合冲刑害破：类型、字、柱位。类型只是术语标注，不是吉凶判断 |
| `calculate_true_solar_time` | `date`、`time`、`timezone`、`longitude` | 真太阳时、地方标准时、经度修正、均时差、夏令时偏移、节气比较用时钟 |

每个结果都用同一个信封：`data`（结构数据）、`links`（带 UTM 的免费排盘、十神、五行参考页链接）、`disclaimer`（站内四语免责声明）、`attribution`。`locale`（`en`、`zh`、`ja`、`ko`）决定链接的语言路径（如 `/zh/free-reading`）和免责声明的语言。

### 客户端配置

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

如果要从本仓库源码运行：在仓库根目录执行 `pnpm install && pnpm build`，然后改用 `"command": "node", "args": ["/绝对路径/bazi-mcp/packages/mcp/dist/index.js"]`。

## 可复现示例

同一个生日：1990-05-15 08:30，男。只换出生地。

| 输入 | 年柱 | 月柱 | 日柱 | 时柱 | `timeBasis` |
|---|---|---|---|---|---|
| 民用时间，不给地点 | 庚午 | 辛巳 | 庚辰 | 庚辰 | `civil_clock` |
| 拉萨（`Asia/Shanghai`，东经 91.1721°） | 庚午 | 辛巳 | 庚辰 | **己卯** | `true_solar` |

时柱为什么变：1990 年 5 月中国实行夏令时（UTC+9），墙上的 08:30 是标准时 07:30。拉萨在东经 120° 以西 28.8°，经度修正 −115.3 分钟，均时差 +3.9 分钟，真太阳时是 05:38:36，落在卯时。

```ts
import { calculateChart } from "@easternfate/bazi-core";

calculateChart({ birthDate: "1990-05-15", birthTime: "08:30", gender: "male",
                 timezone: "Asia/Shanghai", longitude: 91.1721 });
// 年 庚午，月 辛巳，日 庚辰，时 己卯，timeBasis "true_solar"
```

### 计算规则

- 干支由 [`lunar-javascript`](https://github.com/6tail/lunar-javascript)（MIT）排出。
- 00:00 换日。23:00–23:59 出生按晚子时处理：日柱仍取当天，时干按次日日干起。也有流派在 23:00 换日。
- 起运按 lunar-javascript 的默认算法：出生到节气的间隔按天数和时辰数计算（1 天折 4 个月，1 个时辰折 10 天，即 3 天折 1 年），不按分钟。按分钟计算的流派，起运时间最多约相差 10 天（一个时辰）。
- 同时给 `timezone` 和 `longitude`：年柱、月柱按出生瞬间与节气比较；日柱、时柱按真太阳时（NOAA 均时差，先去掉夏令时）。`timeBasis` 为 `true_solar`。
- 只给 `timezone`：年柱、月柱按出生瞬间与节气比较；日柱、时柱按该时区的民用时间，不做经度修正。`timeBasis` 为 `civil_clock`。
- 两个都不给：节气按北京时间（UTC+8）比较，相当于把出生时间当作北京时间。非东八区出生请给时区。
- 只给经度不给时区，或者时区不是合法的 IANA 名称，会直接报错，不会静默排出另一张盘。时辰未知时，两个都不要求：给了 `timezone` 就按该时区当天正午的出生瞬间比较节气，日柱按民用日期；不给就按北京时间正午比较。经度不参与。
- 时辰未知（不传 `birth_time`）：年、月、日柱按当地正午排（给了 `timezone` 按该时区正午比较节气，不给按北京时间正午），不排时柱，不排命宫。
- 大运需要性别。没有性别时 `get_luck_pillars` 返回错误，命盘里也没有大运。

## 在 Glama 上查看

本服务已收录在 [Glama](https://glama.ai/mcp/servers/easternfate/bazi-mcp)。安装前可以在那里浏览工具、查看质量评分，并用 [MCP Inspector](https://glama.ai/mcp/inspector) 在线调用这些工具。

## 开发

```bash
pnpm install
pnpm test        # 先构建两个包，再跑测试
pnpm typecheck
```

## 许可证

MIT。见 [LICENSE](./LICENSE)。

## 链接

- [免费八字排盘](https://easternfate.com/zh/free-reading?utm_source=github&utm_medium=readme&utm_campaign=bazi_mcp)
- [十神参考](https://easternfate.com/zh/reference/ten-gods?utm_source=github&utm_medium=readme&utm_campaign=bazi_mcp)
- [五行参考](https://easternfate.com/zh/reference/five-elements?utm_source=github&utm_medium=readme&utm_campaign=bazi_mcp)

本内容仅供娱乐与自我探索之用，不构成医学、法律或财务建议。
