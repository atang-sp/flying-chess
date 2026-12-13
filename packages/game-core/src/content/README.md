# 玩法内容

每个 `<lang>.json` 就是该语言的完整玩法内容：工具、身体部位、姿势、机关、问答、罚词、玩家名模板。
**这里不是代码。** 加一条工具、改一句罚词、上一套新的内容包，都只改 JSON ——
不需要动 TypeScript，也不需要重新发版。

## 为什么不写在代码里

内容以前硬编码在 `sharedConfig.ts` 里（3196 行，10 种语言混在一起），后果是：

- 每加一条惩罚内容都要走一遍 `v1.21.x` 发版流程
- 内容无法单独下发，付费内容包无处安放
- 翻译改动和高风险规则改动混在同一个 diff 里

现在 `sharedConfig.ts` 只保留规则和结构，玩法内容全部在这里。

## 文件结构

```json
{
  "punishmentConfig": {
    "tools": { "藤条": { "name": "藤条", "intensity": 7, "ratio": 8 } },
    "bodyParts": { "屁股": { "name": "屁股", "sensitivity": 10, "ratio": 80 } },
    "positions": {
      "站立": { "name": "站立", "ratio": 20, "compatibleBodyParts": ["屁股", "后背"] }
    },
    "minStrikes": 10,
    "maxStrikes": 30,
    "step": 5,
    "maxTakeoffFailures": 5,
    "doublePunishmentChance": 20
  },
  "standardTraps": [],
  "partyTraps": [],
  "partyQaQuestions": { "warmup": [], "heating": [], "finale": [] },
  "partyDareInstructions": { "warmup": [], "heating": [], "finale": [] },
  "defaultPlayerName": "玩家{index}"
}
```

`name` 必须和它的键一致。`defaultPlayerName` 里的 `{index}` 会被替换成从 1 开始的序号。

## 改内容时必须守住的不变量

**所有语言的三组条目数量和顺序必须一致。**

`src/utils/punishmentLocalization.ts` 是按 `Object.keys(...)` 的**下标**跨语言映射名称的，
不是按名字——因为同一个工具在每种语言里的名字本来就不同。所以：

- 给中文加第 13 个工具，**必须**同时给其余 9 种语言各加一个，且放在同一个位置
- 删条目同理
- 换顺序会让所有语言的翻译整体错位

`localeContent.test.ts` 会校验槽位对齐、`compatibleBodyParts` 只引用本语言存在的部位、
参数范围合法，以及 10 种语言的工具列表互不相同（防止某个语言忘了翻译直接抄了别的）。

## 加一套内容包（规划中）

当前 JSON 由 `packages/game-core/src/localeContent.ts` 静态导入并缓存。
接远程内容包时，校验要放在**网络边界**（`src/services/communityPacks.ts` 已有的
schema 校验是现成起点），而不是 `localeContent.ts` 的导入边界——那里目前信任构建产物。
