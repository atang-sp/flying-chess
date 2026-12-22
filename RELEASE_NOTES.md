# 飞行棋 Release Notes

## v1.25.1 — 品牌统一为「窈歌飞行棋 / Yaoge Ludo」并接入小说站入口（2026-12-22）

- **统一品牌命名**：主标题、新手引导、手柄标题、高光海报水印、HTML `<title>` 与 PWA 安装名统一升级为 **窈歌飞行棋**（日文为 **窈歌飛行棋**，其余 8 种语言为 **Yaoge Ludo**），副标题保留玩法说明。
- **矩阵导流入口**：首页底部开发者卡片在论坛地址（`spanking.cn.mt`）旁新增小说站链接（`https://novel-mvp.vercel.app`），响应式换行适配移动端，并新增 `external_link_click` 匿名点击事件统计（`forum` / `novel` / `x`）。

---

## v1.25.0 — 主站域名切换至 `ludo.spanking.cn.mt`（2026-12-21）

- **主站独立域名与根路径迁移**：新增 `public/CNAME` 指向 `ludo.spanking.cn.mt`，`vite.config.ts`、PWA `manifest.webmanifest` 与免费社区包目录 `public/community/index.json` 路径统一由 `/flying-chess/` 切换为根路径 `/`。
- **OAuth、统计、邀请与外链同步**：更新 `AuthModal.vue` 生产 OAuth 回调地址、`gameTelemetry.ts` Umami 默认允许域名、`inviteLinks.ts` 招募/邀请地址、论坛外链（`spanking.cn.mt`）与 10 种语言对应词条，以及房间服 `ALLOWED_ORIGINS` 模板与 E2E/诊断脚本路径。

---

## v1.24.1 — 联机房间服域名切换至 `rooms.spanking.cn.mt`（2026-12-16）

- **联机房间服切换**：将生产与默认联机 WebSocket 地址由 `wss://rooms.atang-sp.run.place` 切换至 `wss://rooms.spanking.cn.mt`，并在 GitHub Pages 部署工作流中支持通过 `VITE_ROOM_SERVER_URL` 仓库变量覆盖，便于后续平滑迁移至独立商业域名。
- **部署模板与验收基线同步**：更新 `deploy/room-server/rooms.nginx.conf`、`deploy/room-server/flying-chess-room.service` 默认版本与证书路径，以及 `scripts/online-acceptance-evidence.mjs` 证书 SAN 校验域名。

---

## v1.24.0 — 续局保留、同场传手机、联机再来一局与邀请归因（2026-12-15）

- **未完成对局恢复与 7 天保留**：新增本地存档归档机制，放弃后快照保留 7 天；首页展示未完成对局恢复横幅/卡片（含上次保存时间、玩家当前位置、`继续对局` / `放弃并新开` / `暂时不用` 操作），并在遥测中拆出 `game_resumed`、`game_abandoned` 与续局完成标记。
- **同场传手机交接遮罩（Pass Device）**：新增 `PassDeviceOverlay.vue` 与 `usePassDevice.ts`，开局前可选开启，回合切换时要求下一位玩家确认接手，支持本局一键关闭提醒并上报 `pass_device`。
- **联机升温局再来一局与邀请分享加固**：`packages/game-core/src/onlineProtocol.ts` 与 `apps/room-server/src/server.ts` 新增 `restart_game` 协议（房主在终局后全员在线时一键重开，重置局内状态与成就领取链接）；`src/multiplayer/App.vue` 增强邀请链接一键复制（含选中降级）与系统原生分享。
- **邀请归因与联机/本地漏斗完善**：新增 `src/services/inviteLinks.ts`（招募卡 `?src=recruit`、房间邀请 `?src=room_invite`）和 `src/services/telemetryContext.ts`（人数分桶、本地局数分桶、WebView 识别与渠道归因）；补齐联机漏斗（`online_entry` / `online_room_created` / `online_room_joined` / `online_game_started` / `online_game_completed` / `online_rematch`）与分享归因事件，更新 `scripts/umami-report.mjs` 周报输出与 10 种语言文案。

---

## v1.23.0 — 移动端对局布局、暂停入口加固与构建产物清理（2026-12-13）

- **棋盘全域防遮挡（P0）**：进入游戏对局后，移动端自动隐藏左下角常驻的 4 个系统悬浮按钮（语言切换、配置导出、账户登录、引导偏好），彻底消除对棋盘左下方 31 格与 40 格终点等关键格子的遮挡与误触。
- **安全防误触暂停（P0）**：将右下角悬浮在骰子斜上方的浮动暂停触发器移入顶部导航栏（与设置、主页、音量并列），单手摇骰子时再无误触风险。
- **底部抽屉下滑手势（P1）**：`CellInspector` 格子详情抽屉支持类似原生 App 的向下滑动拖拽关闭（Swipe down to dismiss），拖动平滑跟随手指并在释放时智能判定关闭或回弹。
- **惩罚弹窗吸底操作栏（P1）**：`PunishmentDisplay` 移动端操作栏升级为粘性吸底（Sticky Action Bar）并搭配毛玻璃背景，面对超长变体规则与惩罚说明时，“确认完成”、“求饶”、“跳过”等关键操作按钮永远固定在底部单手可点位置。
- **强制浮层期间的暂停可达性（P0 修复）**：暂停移入顶栏后，机关/惩罚/问答等 `modal-overlay`（z-index 2000）会盖住顶栏，玩到一半被浮层困住就无法暂停或结束本局。现在浮层期间自动切换为一个 z-index 高于 `modal-overlay` 的悬浮入口；移动端仍然隐藏，避免与底部惩罚操作栏抢位置。
- **移除重复暂停按钮（P0 修复）**：顶栏按钮加入后，原有的 `.session-pause-trigger` 标记没有删除，桌面上会同时出现两个「暂停本局」。改为单一入口：常态在顶栏，强制浮层期间才降级为悬浮版。
- **规范与测试防护（P3）**：清理 `index.html` 中重复声明的 viewport meta 标签；新增专项移动端交互端到端回归测试套件。

---

## v1.22.0 — 变现漏斗、玩法内容外置与应用内浏览器降级（2026-12-13）

这一版的出发点是一组真实数据：Umami 90 天内 `game_started` 9,180 → `game_completed` 928，
**完成率 10.1%**；同时 ios-webview 19% + chromium-webview 18%，约四成访客来自应用内浏览器。
下面的改动都是对症的。

### 玩法内容外置（P0）

- 10 种语言的玩法内容从 `sharedConfig.ts` 迁到 `packages/game-core/src/content/<lang>.json`，`sharedConfig.ts` 从 **3196 行降到 1639 行**。加一条工具、改一句罚词、上一套新内容包只需改 JSON，不再需要发版。
- 新增 `localeContent.ts` 作为 JSON → `LocaleContent` 的唯一转换点，构建一次并缓存；标准配置（经典局默认）由 `content/zh.json` 投影而来。
- 迁移用**重构前的代码逐字段比对**验证：10 种语言 + 4 个语言前缀回落场景，含对象键顺序，全部完全一致。
- 新增不变量测试：槽位跨语言对齐（`punishmentLocalization` 按 `Object.keys` 下标映射，错位即翻译串台）、`compatibleBodyParts` 只引用本语言存在的部位、10 种语言工具列表互不相同（防某语言漏翻译直接抄了别的）。
- JSON 导入带 `with { type: 'json' }`：Vite 与 vitest 不要求，但 Playwright 的 Node ESM loader 会报错。

### 变现漏斗埋点（P0）

- `gameTelemetry` 新增 `trackEvent` 与 `TELEMETRY_EVENTS` 事件名表，补齐 intro_view / mode_selected / config_opened / pack_loaded / game_ended / poster_generated / share_clicked / solo_demo / sponsor_impression / sponsor_click。数组顺序即玩家实际经过顺序，相邻两项之比就是转化率。
- `game_started` / `game_completed` 的时序仍由 `startGame` / `finishGame` 独占，直接调 `trackEvent` 传这两个名字会被丢弃，避免重复计数把漏斗打歪。
- `pack_loaded` 带 `channel: catalog | custom`，用来判断要不要做 UGC 投稿后台。
- 赞助**曝光与点击分开上报**：曝光高点击低 = 位置或文案问题；曝光低 = 根本没人走到那。两者修法完全不同。

### 放弃局恢复上报（P0）

- 此前 `finishGame('user_ended')` 完全静默，无法区分“主动放弃”和“webview 挂后台被杀”—— 这两种情况修法完全相反。
- 非完成局现在发 `game_ended`，带 `outcome` 与 `duration_bucket` / `turn_count_bucket`。分桶而非原始值：能回答“游戏是不是太长”，又不会退化成行为追踪。时钟可注入，边界有测试。

### 3 分钟单人样本局（P0）

- 流量主要是单条推文带来的、在应用内浏览器里点开的孤立访客，他们凑不齐 2–8 人，于是根本进不到核心循环。新增单人试玩：掷骰 → 走格 → 抽**真实**惩罚（`generatePunishmentCombinations`）→ 引导组局。
- 刻意不是一种游戏模式：不写本地进度与成就、不上报 `game_started`/`game_completed`，只用独立 `solo_demo` 事件。
- 除起点终点外每格都是惩罚格 —— 原本 8 格只放 3 个惩罚格，存在“掷出 3 再掷 4 直接冲线”的路径，能走完试玩却一次惩罚也没看到。
- 入口按渠道调整：应用内浏览器里它是主按钮且排第一，普通浏览器里是次要按钮排在最后。

### 应用内浏览器降级（P0）

- 新增 `utils/environment.ts`：识别 Twitter / 微信 / QQ / Facebook / Instagram / LINE / Android WebView，并探测 standalone 与 WebRTC。
- 关键约束是**别误伤真浏览器**：Chromium Custom Tabs 不带 `; wv)` 标记，MiuiBrowser、iOS Safari、Android Chrome 均有专门用例锁住不被误判。
- 首页提示条说明受限能力并提供复制链接（**裁掉 query 与 hash**，不转发房间令牌）；clipboard 被拒时把链接直接摆出来让用户手动选，而不是静默失败。
- 多设备手柄按 WebRTC **能力**判断，不支持就把开关换成说明文字，而不是让用户打开一个注定失败的开关。
- 海报：`navigator.share` 不可用时补“长按图片保存”提示 —— 原本只靠 `download` 属性，在 webview 里点了没反应。

### 赞助入口改为失败关闭（P1）

- 由“一个 flag + 一个占位链接”改为“一个 URL 推导全部”：是否显示、渠道、地址全部派生。空值、非 https、含占位词（placeholder / example.com / your- / changeme / todo）一律自动隐藏，**占位链接上线在结构上不可能发生**。
- 渠道支持爱发电 / 面包多；Stripe 将本产品内容类别列为 Restricted Business，不应使用。
- 支持 `VITE_SPONSOR_URL` 注入，并已接入 `deploy.yml` 的构建步骤。

### 工具与工程

- 新增 `scripts/umami-report.mjs`：从 Umami Cloud 或自托管实例拉取产品指标并输出周报（`--days` / `--json` / `UMAMI_BASE`）。Umami Cloud 的 API access 是 Pro 专属，自托管免费且有完整 API。
- `.agentty/` 加入 `.gitignore`。

---

## v1.21.5 — 移动端惩罚配置等号加号可见性修复与图标按钮盒模型加固（2026-10-13）

- 修复 iPhone 13 (iOS WebKit) 等移动端设备上，惩罚设置中工具、部位、姿势模块右上角等号（`=`）与加号（`+`）按钮内容不可见的问题。
- 根因定位与修复：解决全局移动端 `min-height: 44px` 造成的紧凑按钮纵向拉长畸变，清除 iOS 系统原生 `<button>` 默认内边距挤占内容空间的问题，为按钮内 SVG 注入 `flex-shrink: 0` 防止 WebKit Flexbox 空间计算时发生矢量尺寸塌陷。
- 举一反三全面加固：
  - 惩罚配置与比例分配器：等号、加号图标尺寸升级为 16px，按钮在移动端锁定为 28×28px 正方形；所有数值步进器按钮（`.btn-stat`）锁定为 26×26px 正方形，彻底消除变形并提升触控命中率。
  - 机关配置删除按钮（`.btn-remove`）、错误弹窗关闭按钮（`.close-btn`）、调试面板关闭按钮以及主页悬浮设置按钮（`.settings-toggle`）全面解除全局高度拉伸并加固盒模型。
  - 全局样式基础层补齐 `button { -webkit-appearance: none; appearance: none; }` 与 `button svg { flex-shrink: 0; }` 基础防御。
- 新增移动端按钮盒模型与 SVG 渲染自动化回归测试，单元测试（433 项）与端到端测试全数通过。

---

## v1.21.4 — 精简首页开局交互与体验优化（2026-10-13）

- 彻底移除首页冗余的“快速开局推荐”场景卡片网格，消除页面内多处“2人开局”入口的自身重复与认知过载。
- 玩家人数设置新增直观胶囊快捷选项（2人 / 3人 / 4人），一键直接切换人数，同时保留步进器微调支持。
- 主开局操作统一收口到主火箭按钮，文案动态跟随模式与人数响应（如“立即开始经典局（2人）”、“立即开始升温局”）。
- 精简 IntroPage 模版结构与 CSS，净减少 440+ 行冗余代码，开局流清晰聚焦。
- 更新并全数通过 E2E 自动化测试与单元测试套件。

---

## v1.21.2 — 自动引导取消与首页成就入口（2026-10-03）

- 自动引导统一为一个待执行任务，执行前再次检查开关、页面、设置 tab、确认步骤、已展示状态和活动引导；关闭或切换后取消过期任务。
- 移除首次加载的重复调度与确认步骤的嵌套定时器，统一销毁 Driver.js 实例及遮罩；只有实际启动后记录已展示，保留手动关闭与重开。
- 经典与派对首页新增“我的成就”独立入口，打开即展示现有进度、隐藏成就、解锁内容、耻辱墙与海报按钮，移除高级配置中的重复内容。
- 原生成就弹窗支持键盘、Escape 和焦点返回；嵌套海报关闭后回到成就按钮，关闭父面板或离开首页时清理海报及遮罩。
- 压缩 320px 首页人数设置并将可选场景放到主操作之后，保持快速开局突出；同步十种语言。
- 增加取消、过期任务、弹窗层级、刷新进度与离线海报回归；引导 E2E 三轮运行均使用零重试。
- 本轮交付依据自动化验收；用户已免除本轮真实账号、邮件、OAuth、双设备及真实设备验收。

---

## v1.21.1 — 成就解锁反馈与高光海报（2026-10-03）

- 成就扩展至 11 项，展示进度、稀有度和隐藏成就；耻辱墙突出榜首。
- 本机游戏事件新解锁成就时显示短暂提醒，有游戏弹窗或暂停时延后；同局多项解锁合并提醒，结算页集中展示。
- 刷新、登录、云同步与历史进度加载不补弹成就；新局和切换账号清除本局展示状态。
- 已解锁成就与本局结算可生成统一 900×1200 PNG 海报，支持本地预览、离线生成、保存图片及浏览器支持时的系统分享。
- 海报默认隐藏昵称和具体惩罚内容，可主动填写昵称；二维码固定指向公开游戏入口，不包含登录回调、房间或邀请参数。
- 十种语言同步新文案；不改变 classic_v1、party_v3、账号／数据库协议。
- 真实邮箱、第三方授权、双账号和双设备验收仍按 ACCOUNT_SYSTEM_INTEGRATION_PLAN.md 保留为待完成，浏览器模拟和 CI 不代替真人验收。

---

## v1.20.8 — 首次开局与高级配置入口修正（2026-10-01）

- 首页明确经典局、本地升温局、联机升温局，联机入口始终可见；人数、预计时长和快速开局优先展示。
- 高级配置与场景按需展开，修复升温局“高级配置”按钮直接开局的问题；继续复用现有默认规则和预设。
- 首次访问不自动遮挡开局，帮助引导可随时关闭和重开；首页工具移至顶部，避免挡住昵称输入。
- 十种语言同步文案，增加桌面/手机首屏、配置展开、引导重开、窄屏输入、游客刷新与离线开局回归。
- classic_v1、party_v3 和账号/数据库协议保持不变，无数据库迁移。
- P0 真实生产双账号、邮件、论坛/X 和真机验收仍待专用安全配置及人工操作；自动化通过不等于这些流程已验收。完整矩阵见 ACCOUNT_SYSTEM_INTEGRATION_PLAN.md。

---

## v1.20.7 — 账号与云同步可靠性升级（2026-10-01）

- 账号本地数据独立保存，游客数据显式导入；切换账号时隔离旧任务和迟到响应。
- 离线修改与待上传状态持久化，联网自动重试；同步冲突重新拉取并合并，避免覆盖并发写入。
- 进度使用设备累计计数：不同设备独立累加，相同设备重试去重；历史累计保守迁移。
- 邮箱登录与注册分离，新增密码找回与重设；会话恢复自动同步。
- 云端配置回填界面，进行中的对局保留原规则。
- 生产数据库已应用防协议降级保护，拒绝旧客户端删除设备计数元数据。
- 验证：426 项单元测试、90 项浏览器测试及隔离 PostgreSQL 数据库测试通过；生产保护函数已用临时表验证。

---

## v1.20.2 — 生产环境 OAuth 回调全量硬编码锁定（2026-09-30）

### 🐛 问题修复 / Bug Fixes

- **强制锁定生产环境 OAuth 重定向目标**：`AuthModal.vue` 在生产环境下显式锁定回调地址为 `https://atang-sp.github.io/flying-chess/`，彻底杜绝任何由于相对路径解析偏差或缓存导致的根域名 404 跳转。

---

## v1.20.1 — 修复 OAuth 回调重定向路径与优化论坛登录（2026-09-30）

### 🐛 问题修复 / Bug Fixes

- **修复 OAuth 重定向路径**：修正 `AuthModal.vue` 中第三方登录的 `redirectTo` 地址，携带完整 `pathname`（如 `/flying-chess/`），确保在 GitHub Pages 二级子目录下授权后正确重定向回游戏页面。
- **完善 SP 社区论坛单点登录接入**：服务端部署基于 DiscourseConnect 的 OpenID Connect/OAuth2 桥接器与 JWKS 密钥服务，打通论坛一键登录认证全链路。

---

## v1.20.0 — Supabase 账号系统与云端同步（2026-09-29）

### ☁️ 云端同步与账号系统 / Supabase Cloud Sync & Account System

- **Supabase 账号认证体系**：支持邮箱/密码注册、登录与密码找回，预留 X (Twitter) 与 SP 社区论坛 (Discourse) 快捷登录；采用本地优先（Local-First）架构，未登录或断网时游戏完全不受影响。
- **全量配置与成就进度双向同步**：
  - `user_configs`：同步棋盘、惩罚/机关规则、玩家名单、事件卡包、Party Studio 场景与个性化外观配置。
  - `game_progress`：同步成就墙、耻辱墙、对局胜负、受罚/求饶纪录、最高连击统计。
- **双向智能合并算法**：登录后自动将本地进度与云端记录取最高值/并集无损合并，防止多设备游玩时进度覆盖与丢失。
- **自动化 Schema 与行级安全**：提供 `scripts/apply-supabase-schema.mjs` 自动化数据库初始化工具，所有云端表全量启用 Row Level Security (RLS) 保护用户隐私。
- **多语言与交互升级**：右上角新增账户与同步状态面板，实时显示同步状态与时间戳，并支持一键手动同步；全套 10 种语言同步文案补充完毕。

---

## v1.19.12 — 棋盘格子详情与核心对局流程全量国际化修补（2025-09-28）

### 🌍 棋盘卡片与运行期文本彻底本地化 / Complete Localization Cleanup

- **棋盘卡片详情与惩罚卡片全量本地化**：补齐全套 10 种语言中 18 个 `board_cell_detail_*` 键值，彻底消除非中文下卡片显示 `board_cell_detail_tool` 等 raw key 的问题；工具、部位、姿势、次数、动态翻倍后缀及上下玩家前缀全量适配 10 国语言并具备语言切换即时响应能力。
- **手柄控制器多语言接入**：`ActionPanel`、`ConnectionScreen`、`ConnectionStatus`、`MiniBoard` 等手柄控制器组件与 `useMultiDeviceHost` / `useMultiDeviceController` 全面接入 i18n（新增 24 个 `ctrl_*` 键），局域网连接、房间状态及配对错误提示全量本地化。
- **主流程运行期提示彻底去中文化**：消除 `App.vue` 中的中文字符串泄漏，涵盖单机对局恢复确认弹窗 (`resume_session_confirm`)、起飞成功移动提示 (`takeoff_success_move_1`)、三段移动路径格式化 (`effect_display_origin`、`effect_display_cell_n`、`app_rest_in_cell`)、派对模式配置无效弹窗以及投票票数统计。
- **语言包权威对齐**：全套 10 种语言包词条对齐扩展至 882 条，`npm run i18n:check` 与 50 套测试套件（413 项测试）全数通过。

---

## v1.19.11 — 默认惩罚工具/部位/姿势多语言动态适配（2025-09-28）

### 🌍 惩罚实体跨语言即时适配 / Multi-language Punishment Entity Localization

- **动态实体多语言转换**：新增 `punishmentLocalization.ts`，支持将 12 款默认工具、5 个受罚部位、5 种受罚姿势及其执行描述模板在 10 种支持语言（中文、英语、日语、韩语、西班牙语、法语、德语、俄语、葡萄牙语、意大利语）之间自动双向实时映射。
- **展示层全局适配**：`PunishmentDisplay`、`PunishmentConfirmation`、`TakeoffPunishmentDisplay`、`MercyDecision` 及棋盘详情等展示层全面接入动态多语言转换，彻底解决非中文界面下受罚弹窗仍出现中文“尺子/屁股/跪趴”的问题，保证不同语言下完整母语沉浸感。
- **配置与棋盘响应式同步**：切换语言时自动同步当前语言的默认惩罚与机关配置，并在未开始游戏时实时重构棋盘；惩罚配置面板中的“恢复默认”自适应跟随当前选择的界面语言。

---

## v1.19.10 — 国际化里程碑版本（2025-09-28）

> **International Localization Milestone Release**
> This release marks the completion of comprehensive i18n support across the entire application.

---

### 🌍 概述 / Overview

v1.19.10 是飞行棋的**国际化里程碑版本**，实现了从运行期硬编码中文字符串到完整多语言支持的全面升级。

本版本支持 **10 种语言**，玩家可在游戏内实时切换，无需刷新页面。所有动态文案、Toast 通知、游戏事件、社区卡包元数据均实现本地化。

**Supported Languages（支持语言）：**
`zh-CN` · `zh-TW` · `en` · `ja` · `ko` · `fr` · `de` · `es` · `ru` · `ar`

---

### ✨ 主要变更 / What's New

#### Phase 1 — 运行期字符串全面 i18n 化

消除了所有运行期硬编码中文字符串，涵盖：

- **`src/App.vue`**：Toast 通知、Party 事件广播、惩罚变体文案、游戏状态文本、driver.js 新手引导（6 个引导函数统一重构为 `createGuideDriver()`）
- **`src/components/AuthModal.vue`**：云同步未配置提示
- **`src/components/ConfigExport.vue`**：导出/导入错误提示、说明文档弹窗（`showDocumentation`）
- **`src/controller/components/`**（5 个组件）：手机手柄端所有 UI 标签
  - `ConnectionScreen.vue`、`ActionPanel.vue`、`ControllerMain.vue`
  - `ControllerDice.vue`、`GameEndScreen.vue`

#### Phase 2 — 游戏内持久语言切换器

- **`src/utils/locale.ts`**：新增 `SUPPORTED_LANGUAGES` 常量和响应式 `currentLanguageRef`，作为全局语言状态的唯一权威入口
- **`src/App.vue`**：顶部导航区新增**毛玻璃风格语言切换下拉菜单**（支持移动端折叠）
- **`src/components/IntroPage.vue`**：切换至消费共享的 locale 状态，与主应用保持同步

#### Phase 3 — 社区包 / 事件卡 / 场景编辑器多语言 Schema

**社区卡包（Community Packs）：**

- `CommunityPackMetadata` 接口新增可选字段：`title_i18n`、`description_i18n`、`tags_i18n`
- 新增三个辅助函数：`getLocalizedPackTitle()`、`getLocalizedPackDescription()`、`getLocalizedPackTags()`，支持语言回退
- `public/community/index.json` 及所有卡包 JSON（3 个）补齐 10 种语言元数据
- `src/components/CommunityPackBrowser.vue`：语言切换即时响应卡包展示

**Party 事件卡（Party Event Cards）：**

- `PartyEventCard` 接口新增：`title_i18n`、`description_i18n`、`tags_i18n`（可选）
- `validatePartyEventDeck()` 扩展 i18n 字段格式校验
- `src/components/PartyEventCardOverlay.vue`：新增本地化计算属性，标题/描述/标签/Prompt/投票选项均动态响应语言切换

**场景编辑器（Party Studio）：**

- `PartyStudioConfig` 接口新增 `name_i18n` 可选字段
- `src/components/PartySceneSelector.vue`：通过 `$te`/`$t` 动态检测并渲染场景预设的本地化名称与描述，自动回退到原始 `config.name`
- `getLocalizedStudioName()` 辅助函数

**词库扩充：**

- 10 种语言词库从 **799 条 → 822 条**（新增 23 个词条，涵盖场景预设名称/描述及 6 张核心事件卡的标题/描述/选项）

#### Phase 4 — 英文文档

- **`README.en.md`**（新建）：完整英文项目文档，含特性介绍、玩法说明、10 种语言支持列表、社区包 Schema 说明、隐私遥测、安装部署、技术栈
- **`README.md`**：顶部与底部添加双语互链导航（中英互跳）

---

### 📊 质量矩阵 / Quality Matrix

| 指标                 | 结果                                          |
| -------------------- | --------------------------------------------- |
| i18n 词条对称性      | ✅ 10/10 语言，822 词条，100% 对称            |
| TypeScript 类型检查  | ✅ 0 错误（主工程 + game-core + room-server） |
| ESLint 检查          | ✅ 0 warnings，0 errors                       |
| 单元测试             | ✅ 407 个测试，49 个测试文件，全部通过        |
| 格式检查（Prettier） | ✅ 全仓库通过                                 |

---

### 🔄 向后兼容性 / Backward Compatibility

本版本**完全向后兼容**：

- 现有社区卡包无需修改，`*_i18n` 字段为**可选**，缺失时自动回退到原始 `title`/`description`/`tags` 字段
- 游戏规则逻辑（`classic_v1` / `party_v3`）未作任何修改
- 默认语言行为与之前版本一致（跟随浏览器 locale）
- E2E 测试默认 locale（`zh-CN`）保持不变

**社区包作者注意**：如需为您的卡包添加多语言支持，可参照以下 Schema 扩展：

```json
{
  "title": "原始标题（回退值）",
  "title_i18n": {
    "en": "English Title",
    "zh-TW": "繁體中文標題",
    "ja": "日本語タイトル"
  }
}
```

---

### 📁 受影响文件清单 / Changed Files

<details>
<summary>展开查看完整列表（57 个文件）</summary>

**核心源码：**

- `src/App.vue`
- `src/utils/locale.ts`
- `src/components/AuthModal.vue`
- `src/components/ConfigExport.vue`
- `src/components/IntroPage.vue`
- `src/components/CommunityPackBrowser.vue`
- `src/components/PartyEventCardOverlay.vue`
- `src/components/PartySceneSelector.vue`
- `src/services/communityPacks.ts`
- `src/services/partyStudio.ts`
- `packages/game-core/src/partyEvents.ts`

**手柄端组件：**

- `src/controller/components/ConnectionScreen.vue`
- `src/controller/components/ActionPanel.vue`
- `src/controller/components/ControllerMain.vue`
- `src/controller/components/ControllerDice.vue`
- `src/controller/components/GameEndScreen.vue`

**语言词库（10 个文件）：**

- `src/locales/zh-CN.json`、`zh-TW.json`、`en.json`、`ja.json`、`ko.json`
- `src/locales/fr.json`、`de.json`、`es.json`、`ru.json`、`ar.json`

**社区数据：**

- `public/community/index.json`
- `public/community/packs/classic-adventure.json`
- `public/community/packs/family-fun.json`
- `public/community/packs/office-party.json`

**测试：**

- `src/tests/communityPacks.test.ts`
- `src/tests/partyStudio.test.ts`

**文档：**

- `README.md`
- `README.en.md`（新建）

**构建产物：**

- `docs/**`（`npm run deploy:docs` 重新生成）

**版本：**

- `package.json`（`1.19.9` → `1.19.10`）

</details>

---

### 🙏 致谢 / Acknowledgments

感谢所有为飞行棋的国际化推进做出贡献的社区成员。

---

_Generated for release v1.19.10_
