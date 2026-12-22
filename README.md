# 🎲 惩罚飞行棋（Ludo Punishment Game）

[English](README.en.md) | [中文文档](README.md)

一个基于 **Vue 3 + TypeScript** 的创新飞行棋游戏，支持自定义惩罚机制、机关陷阱、匿名统计和多端适配。适合聚会、娱乐和“自律”场景。

---

## ✨ 主要特性

- **自定义惩罚系统**：支持多种工具、身体部位、受罚姿势的自由组合，自动生成惩罚方案。
- **机关陷阱**：棋盘可配置机关格，触发特殊事件或惩罚。
- **3D 骰子动画**：真实 3D 效果，动画可自定义。
- **匿名统计**：生产环境使用无 Cookie 的 Umami 统计关键游戏流程，不上传玩家姓名或配置内容。
- **双模式**：经典局冻结既有规则；实验性的升温局提供约 20 分钟三幕节奏、干预筹码与同场反应。
- **手机当手柄**：升温局可开启多设备模式；原生 WebRTC 通过两屏交换配对数据在局域网直连，不依赖云端信令或中继。
- **可配置终局结算**：升温局可自定义胜者奖惩动作、次数与单位，可选败者梯度，最后一名惩罚最重。
- **事件卡与命运轮盘**：独立卡池支持回合、连续惩罚和骰点触发，包含逐人投票计票、全员猜拳，并可导入/分享 JSON 卡包。
- **交互小游戏**：机关和事件可触发反应速度、记忆翻牌与快速问答，并把结果带入下一次惩罚。
- **静态社区市场**：GitHub Pages 索引提供评分、标签与一键加载，也可直接加载受校验的 HTTP(S) JSON。
- **进度与成就**：累计完成局数、受罚、求饶和连锁，展示 11 项成就、进度与稀有度；游戏中新解锁轻量提醒，结算页汇总，登录后可云同步。
- **高光海报**：成就和本局结算支持本机生成 PNG、保存图片及浏览器支持时的系统分享；昵称默认隐藏，二维码指向公开游戏入口。
- **Party Studio**：可选的场景编辑器支持幕数/时间门控、格子比例、Q&A/Dare 内容池、拖拽棋盘和主题。
- **多端适配**：响应式设计，适配桌面和移动端。
- **版本号与构建时间显示**：右上角实时显示版本号，支持 Git Tag 自动注入。
- **新手引导**：内置可重置的新手引导，帮助快速上手。

---

## 🏁 游戏玩法简介

1. **本局玩法**：首页选择经典局或实验性的升温局，并记住当前设备上一次选择。
2. **玩家设置**：经典局支持 1-x 名玩家；升温局至少两人，输入昵称后开始游戏。
3. **掷骰子**：点击骰子进行移动，动画真实。
4. **格子类型**：
   - ⚡ 惩罚格：触发自定义惩罚（工具/部位/姿势/次数等）。
   - 💀 机关格：触发特殊事件或额外惩罚。
   - 🎁 奖励格：前进步数或获得奖励。
   - ⬅️ 后退格、🔄 回到起点、😴 休息格等。
5. **惩罚确认与统计**：经典局开始前可确认/调整惩罚组合，自动统计分布。
6. **胜利奖励**：第一个到达终点的玩家可对其他玩家进行奖励惩罚。

### 升温局（party_v3）

- 一键使用默认场景开局，暖场、升温、终局依次可见。全局热度从 0 累积到 100：
  30 进入升温、70 进入终局、100 等当前完整轮结束后结算；切幕和结束都只发生在轮边界。
- 第 3/6 轮与 6/14 分钟的原有切幕条件仍是兜底；热度与轮数/非暂停活跃时间取更靠后的阶段，
  阶段不会回退。原有 20 分钟结束条件继续有效。
- 每位玩家开局有 1 枚可再生气势筹码，最多持有 3 枚，每回合最多使用一枚：可重掷、
  随机二选一，也可在惩罚结算前转嫁、加码或免疫。
- 成功反应增加 2 热度并奖励反应者 1 枚筹码；完成普通惩罚增加 5 热度，完成加码/双倍、
  连锁或双向/多人惩罚还会增加固定热度并为实际参与者各奖励 1 枚筹码。
- 升温幕和终局幕会随机触发盲盒、条件、延迟或双向惩罚变体；盲盒在明确揭晓前隐藏全部细节。
- 条件变体由现场录入条件并判定减半；延迟变体进入目标玩家下回合队列；双向变体会强制交换角色完成第二次。
- 完成两局后解锁额外“返场惩罚”：同一目标在首次确认后再完成减半次数，四种核心变体不受进度门控。
- 事件卡可按每 N 回合、连续惩罚或特定骰点触发；逐人投票会统一计票，全员猜拳会统一揭晓，临时倍率和玩家绑定会进入后续规则结算。
- 机关或事件可启动反应速度、记忆翻牌、快速问答；赢家免罚或失败加倍为一次性效果。
- 每轮轮换一次非当前玩家反应：预测 `1–3` 或 `4–6`，猜中可保留点数或改为
  `7 − 当前点数`；同一次骰子最多改变一次。
- 活跃时长达到 20 分钟或热度达到 100 后完成当前轮，位置最远者胜；并列玩家各掷骰决胜。
- 结算页生成仅在当前设备显示的高光卡，不上传惩罚正文或玩家身份。
- 运行中的升温局不能无损切换玩法；结束或明确重置后返回首页再选择。
- 玩法选择缓存绑定规则集版本；旧的无版本或 `party_v2` Party 缓存会回退经典局，必须重新显式选择 `party_v3`。
- 首页的社区配置、跨局进度和 Party Studio 都是本地优先、显式启用；经典局保持 `classic_v1`，
  不初始化或显示 Party 热度，也不读取这些实验规则。
- 固定公式、贡献分配、权威入口和幂等边界见 [`PARTY_MOMENTUM.md`](https://github.com/atang-sp/flying-chess/blob/2a8aec7/docs/PARTY_MOMENTUM.md)（原文在 `893f155` 被 `deploy:docs` 脚本的 `rm -rf docs` 误删，已从历史取回链接）。

### 社区配置目录

- 静态索引位于 `public/community/index.json`，示例包位于 `public/community/packs/`，部署后由同一 GitHub Pages 站点提供。
- 远程配置仅接受 HTTP(S)、最大 500KB，并在应用前校验 schema、事件卡、终局配置和 Party Studio 配置。
- 无 `content-length` 的远程响应也按数据流累计字节，超过上限立即取消读取。
- 市场评分与标签来自静态目录，不需要账号、数据库或服务端；也支持 GitHub Gist 等直接 JSON 地址。

### 本地进度与解锁

- 首页高级选项中的成就列表可查看累计进度、稀有度和已解锁成就；历史进度、刷新、登录和云同步不重复弹出提醒。
- 游戏中提醒在惩罚、小游戏等弹窗结束后显示；结算页汇总本局新解锁成就。累计成就属于当前账号／设备，不自动归属于本局某位玩家。
- 已解锁成就和结算页的“制作海报”支持本地预览和保存 PNG；海报默认不含昵称或具体惩罚内容，用户可主动填写昵称。导出不上传图片，不支持系统分享的浏览器仍可保存图片后手动分享。
- 记录完成局数、实际确认的惩罚次数、求饶次数、最长连锁和各惩罚变体完成次数。
- 进度解锁记忆/问答小游戏机关和额外返场惩罚；四种 `party_v3` 核心惩罚变体始终可用。
- 本地玩法的玩家昵称只用于当前设备的耻辱墙；联机升温局昵称会在本房间内广播，并只在房间服务器内存中保留至房间结束（最长 2 小时）。两者都不进入匿名遥测；首页“清除本地游戏数据”会删除当前设备的本地昵称数据。

### Party Studio

- `启用自定义场景` 是显式开关；关闭时继续使用四个内置预设。
- 可编辑 1–3 幕、轮次/分钟门控、结束时间、20–100 格棋盘比例、逐幕 Q&A/Dare 内容池。
- 可拖拽交换内部格子位置，并选择极光、余烬或午夜主题及自定义强调色。

---

## ⚙️ 配置与自定义

### 游戏参数

- 共享配置契约与默认值位于 `packages/game-core/src/sharedConfig.ts`，
  `src/config/gameConfig.ts` 作为浏览器端兼容入口，可自定义：
  - 棋盘格数、布局
  - 惩罚工具（如手掌、尺子、藤条等，强度1-10）
  - 身体部位（如屁股、手心、大腿等，敏感度1-10）
  - 受罚姿势（如站立、手扶墙、跪趴等）
  - 惩罚次数范围、步长
  - 机关格、奖励格、后退格等数量和分布

### 匿名统计

- 遥测逻辑集中在 `src/services/gameTelemetry.ts`，生产环境通过 Umami Cloud 的
  `script.js` 上报，本地开发默认禁用。
- 自定义事件只包含应用版本、玩法、规则集、设备类型以及玩家数、局长、回合数的宽分桶。
- 不上传玩家姓名、惩罚内容、导入配置、原始玩家数、原始时长、原始回合数或任何自定义标识符。
- 不调用 `umami.identify()`，不加载 `recorder.js`，不启用录屏、热力图或性能采集。
- 生产构建从 GitHub Actions 仓库变量 `UMAMI_WEBSITE_ID` 和 `UMAMI_SCRIPT_URL`
  注入配置；Website ID 必须是 UUID。

### 版本号与构建时间

- 版本号自动注入，优先使用环境变量、Git Tag、`package.json`
- 构建时间自动显示
- 相关逻辑见 `vite-plugin-version.ts` 和 `src/config/version.ts`

---

## 📊 统计与分析

- v1.7.4 仅记录 `app_open`、`setup_started`、`game_started`、`game_completed`、
  `game_ended` 和 `play_again` 六类自定义事件，玩法固定为 `classic`。
- v1.8.0 在用户真实选择或切换本局玩法后增加 `mode_selected` 和
  `mode_switched`；所有生命周期事件区分 `mode_id`（`classic`/`party`）与
  `ruleset_version`（`classic_v1`/`party_v3`）。
- Umami 保留标准匿名页面和会话元数据；跟踪器限制域名为 `ludo.spanking.cn.mt`，尊重
  Do Not Track，并排除 URL 查询参数与 Hash。
- 统计基线从 v1.7.4 成功部署后开始，历史游戏不会补算。
- 广告拦截、Do Not Track、离线、关闭或刷新页面、脚本加载失败和换设备都会造成少算。
  应用不使用指纹、持久化队列、离线补传或重试来提高上报率。
- 仓库没有 Supabase 统计后端，也没有本地统计弹窗或统计重置入口。

---

## 🛠️ 安装与运行

### 环境要求

- Node.js 20+
- npm 或 yarn

### 安装步骤

```bash
# 1. 克隆项目
git clone https://github.com/atang-sp/flying-chess.git
cd flying-chess

# 2. 安装依赖
npm install

# 3. 启动开发服务器
npm run dev

# 4. 访问应用
# 打开浏览器访问: http://localhost:5173/
```

### 构建与部署

```bash
# 构建生产版本
npm run build

# 使用 Git Tag 构建（推荐生产环境）
npm run build:tag

# 预览生产版本
npm run preview
```

### 常见问题

**Q: 访问 localhost:5173 出现 404 错误？**
A: 请确认访问 `http://localhost:5173/`；应用已改为根路径部署，不再带 `/flying-chess/` 前缀。

**Q: 安装依赖时出现 PrimeVue 相关错误？**
A: 确保安装了所有必需的依赖：

```bash
npm install @primevue/themes
npm install primevue primeicons
```

---

## 🚀 部署

- **生产站点**：`https://ludo.spanking.cn.mt/`（GitHub Pages 自定义域名，根路径部署）
- **GitHub Pages**：支持自动/手动部署，详见 `deploy.sh` 和 `.github/workflows/deploy.yml`
- **联机升温局**：从首页显式进入；2–8 名玩家通过各自手机连接
  `wss://rooms.spanking.cn.mt`。公共棋盘由服务器权威同步，预测、惩罚选择、投票、
  猜拳和小游戏答案按玩家投影。刷新或短暂断网会自动恢复原席位，主持人只能在 90 秒保护期后、
  新回合安全节点移除离场玩家。
- **房间服务**：构建、128 MiB 容量限制、Discourse Nginx/WSS 反代、监控和回滚步骤见
  `deploy/room-server/README.md`。协议版本、health/readiness、graceful drain、私有指标与
  release smoke 合同见 [ONLINE_OPERABILITY.md](https://github.com/atang-sp/flying-chess/blob/2a8aec7/docs/ONLINE_OPERABILITY.md)。房间只在内存中保存，最长 2 小时；服务重启会结束房间。
- **Umami Cloud**：生产网站名为 `flying-chess-production`，域名为
  `ludo.spanking.cn.mt`；Replays、Heatmaps、Performance 与公开 Share URL 必须保持关闭。
- **Vercel/Netlify**：直接连接仓库，构建命令 `npm run build`，输出目录 `dist`
- **自定义服务器**：将 `dist` 目录部署到任意静态服务器

---

## 🏷️ 版本管理

- 右上角显示当前版本号和构建时间
- 开发环境显示 `dev`，生产环境显示实际版本号（如 `v1.2.3`）
- 支持通过 Git Tag 自动注入版本号

---

## 📱 移动端支持

- 响应式布局，适配手机、平板、PC
- 触摸优化，移动端体验良好

---

## 🧩 技术栈

- **前端框架**：Vue 3 + TypeScript
- **构建工具**：Vite
- **UI/动画**：CSS3 + 3D 变换
- **匿名统计**：Umami Cloud（仅生产环境）
- **PWA 支持**：可安装为桌面/移动应用

---

## 📚 相关文档

- 共享游戏参数与惩罚规则详见 `packages/game-core/src/sharedConfig.ts` 和
  `packages/game-core/src/ruleResolution.ts`；浏览器端兼容入口见 `src/config/gameConfig.ts`
- 匿名统计事件契约与隐私边界见 `src/services/gameTelemetry.ts`
- 联机协议、运维、发布顺序与回滚合同见
  [ONLINE_OPERABILITY.md](https://github.com/atang-sp/flying-chess/blob/2a8aec7/docs/ONLINE_OPERABILITY.md)
- 生产核验时的固定 allowlist 报告与禁止采集项见
  [SAFE_PRODUCTION_DIAGNOSTICS.md](https://github.com/atang-sp/flying-chess/blob/2a8aec7/docs/SAFE_PRODUCTION_DIAGNOSTICS.md)
- 版本号注入逻辑见 `vite-plugin-version.ts`
- 详细开发路线、更新日志请见 [ROADMAP.md] 和 [RELEASE_NOTES.md]（如有）

> 上述两份运维合同原本放在 `docs/`，被 `deploy:docs` 脚本里的 `rm -rf docs`
> 连目录一起删掉了（`893f155`）。现在是删除前版本的可读快照，
> 不保证与当前实现逐条一致。

---

## 📄 许可证

MIT License

---

## 🤝 贡献

欢迎提交 Issue 和 Pull Request 改进本项目！

---

享受游戏，健康娱乐！🎲✨

---

英文版使用文档请参见 [README.en.md](README.en.md)。如需更多开发支持，欢迎提交 Issue。
