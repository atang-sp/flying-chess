#!/usr/bin/env node
/**
 * 拉取 Umami Cloud 的产品指标，输出一份可读的周报。
 *
 *   node scripts/umami-report.mjs              # 默认 90 天
 *   node scripts/umami-report.mjs --days 7
 *   node scripts/umami-report.mjs --days 7 --json   # 只要原始 JSON
 *   UMAMI_BASE=http://localhost:3000/api node scripts/umami-report.mjs   # 自托管
 *
 * API key 从环境变量 UMAMI_API_KEY 读取，没有则从仓库根目录的 .secrets.local
 * 读一行 `UMAMI_API_KEY=...`（该文件被 .gitignore 的 `*.local` 覆盖）。
 * 自托管的 key 在 Umami 后台 Settings → API Keys 生成，或直接用登录后的
 * `Authorization: Bearer <token>`——两种都能通过 UMAMI_TOKEN 传入。
 *
 * 这个 key 不能带 VITE_ 前缀 —— 那会把它打进前端产物。
 */
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')
// Umami Cloud 用 https://api.umami.is/v1；自托管用 http://<host>/api
const API = (process.env.UMAMI_BASE || 'https://api.umami.is/v1').replace(/\/$/, '')
const WEBSITE_ID = 'b20ac6ad-c931-4c10-ba76-17d344f86534'

function readApiKey() {
  if (process.env.UMAMI_API_KEY?.trim()) return process.env.UMAMI_API_KEY.trim()
  if (process.env.UMAMI_TOKEN?.trim()) return process.env.UMAMI_TOKEN.trim()
  try {
    const raw = readFileSync(resolve(ROOT, '.secrets.local'), 'utf8')
    for (const name of ['UMAMI_API_KEY', 'UMAMI_TOKEN']) {
      const line = raw.split('\n').find(entry => entry.trim().startsWith(`${name}=`))
      if (line)
        return line
          .slice(line.indexOf('=') + 1)
          .trim()
          .replace(/^["']|["']$/g, '')
    }
  } catch {
    /* 文件不存在就落到下面的报错 */
  }
  console.error(
    '✗ 缺少 Umami 凭据。\n' +
      '  Umami Cloud 的 API 需要 Pro 计划；自托管则免费。\n' +
      '  自托管：UMAMI_BASE=http://localhost:3000/api 并设置 UMAMI_API_KEY 或 UMAMI_TOKEN\n' +
      '  echo "UMAMI_API_KEY=你的key" >> .secrets.local'
  )
  process.exit(1)
}

const argv = process.argv.slice(2)
const daysArg = argv.indexOf('--days')
const DAYS = daysArg === -1 ? 90 : Number(argv[daysArg + 1])
const asJson = argv.includes('--json')
const WEBSITE = argv.includes('--website') ? argv[argv.indexOf('--website') + 1] : WEBSITE_ID

if (!Number.isFinite(DAYS) || DAYS <= 0) {
  console.error('✗ --days 需要一个正整数')
  process.exit(1)
}

const KEY = readApiKey()
const END = Date.now()
const START = END - DAYS * 24 * 60 * 60 * 1000

async function api(path, params = {}) {
  const url = new URL(`${API}/websites/${WEBSITE}${path}`)
  url.searchParams.set('startAt', String(START))
  url.searchParams.set('endAt', String(END))
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, String(value))

  const response = await fetch(url, {
    headers: {
      // 自托管也接受 Okta 风格的 bearer token。
      ...(process.env.UMAMI_TOKEN
        ? { authorization: `Bearer ${process.env.UMAMI_TOKEN}` }
        : { 'x-umami-api-key': KEY }),
      accept: 'application/json',
    },
  })
  const text = await response.text()
  if (!response.ok) {
    throw new Error(`${path} → HTTP ${response.status}: ${text.slice(0, 300)}`)
  }
  try {
    return JSON.parse(text)
  } catch {
    throw new Error(`${path} → 返回的不是 JSON: ${text.slice(0, 200)}`)
  }
}

const pct = value => `${(value * 100).toFixed(1)}%`
const num = value => Number(value ?? 0).toLocaleString('en-US')
const duration = seconds => {
  const total = Math.round(Number(seconds ?? 0))
  const minutes = Math.floor(total / 60)
  return minutes > 0 ? `${minutes}m ${total % 60}s` : `${total}s`
}

const [stats, pageviews, events, paths, referrers, countries, devices, browsers] =
  await Promise.all([
    api('/stats'),
    api('/pageviews', { unit: 'day', timezone: 'Asia/Shanghai' }),
    api('/metrics', { type: 'event', limit: 200 }),
    api('/metrics', { type: 'path', limit: 20 }),
    api('/metrics', { type: 'referrer', limit: 20 }),
    api('/metrics', { type: 'country', limit: 20 }),
    api('/metrics', { type: 'device', limit: 10 }),
    api('/metrics', { type: 'browser', limit: 10 }),
  ])

if (asJson) {
  console.log(
    JSON.stringify(
      { days: DAYS, stats, events, paths, referrers, countries, devices, browsers, pageviews },
      null,
      2
    )
  )
  process.exit(0)
}

const line = (label, value) => console.log(`  ${label.padEnd(14)} ${value}`)

console.log(`\n飞行棋 · Umami 最近 ${DAYS} 天\n${'─'.repeat(64)}`)

console.log('\n■ 概览')
line('独立访客', num(stats.visitors))
line('访问次数', num(stats.visits))
line('浏览量', num(stats.pageviews))
line('跳出率', pct(stats.bounces))
line('平均时长', duration(stats.totaltime))
if (stats.visits) {
  line('人均页数', (stats.pageviews / stats.visits).toFixed(2))
  line('人均时长', duration(stats.totaltime / stats.visits))
}

const sessions = events.find(event => event.x === 'game_started')?.y ?? 0
const completes = events.find(event => event.x === 'game_completed')?.y ?? 0

console.log('\n■ 事件')
if (events.length === 0) {
  console.log('  （窗口内没有事件上报）')
} else {
  const widest = Math.max(...events.map(event => String(event.x).length))
  for (const event of events) {
    console.log(`  ${String(event.x).padEnd(widest)}  ${num(event.y)}`)
  }
}

if (sessions > 0) {
  console.log('\n■ 已知漏斗（部分 —— 新的漏斗事件需要部署后才有数据）')
  line('开局', `${num(sessions)}（占访客 ${pct(sessions / Math.max(stats.visitors, 1))}）`)
  line('玩完', `${num(completes)}`)
  line('局内完成率', pct(completes / sessions))
}

const section = (title, rows, limit = 15) => {
  if (!rows?.length) return
  console.log(`\n■ ${title}`)
  const widest = Math.max(...rows.slice(0, limit).map(row => String(row.x).length))
  for (const row of rows.slice(0, limit)) {
    console.log(`  ${String(row.x).padEnd(widest)}  ${num(row.y)}`)
  }
}

section('页面', paths)
section('来源', referrers)
section('国家/地区', countries)
section('设备', devices, 5)
section('浏览器', browsers, 5)

const active = pageviews.pageviews?.filter(point => point.y > 0) ?? []
if (active.length > 0) {
  console.log(`\n■ 每日（有流量的 ${active.length} 天）`)
  const peak = Math.max(...active.map(point => point.y))
  for (const point of active) {
    const date = new Date(point.x).toISOString().slice(5, 10)
    const bar = '█'.repeat(Math.max(1, Math.round((point.y / peak) * 32)))
    console.log(`  ${date}  ${bar} ${num(point.y)}`)
  }
}

console.log('')
