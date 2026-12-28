#!/usr/bin/env node
// Check a wiki note with Search Fragments before it is saved.
// Zero dependencies. Node 18+.
//
//   node scripts/check-note.mjs notes/page.md
//   node scripts/check-note.mjs notes/page.md --write
//   node scripts/check-note.mjs notes/page.md --json
//   cat notes/page.md | node scripts/check-note.mjs -
//   node scripts/check-note.mjs notes/page.md --run-tag wiki-e2e

import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export const VERSION = '0.1.0'
export const CLIENT_NAME = 'search-fragments-llm-wiki-skill'
export const USER_AGENT =
  'search-fragments-llm-wiki-skill/0.1.0 (+https://github.com/Searchfragments/search-fragments-llm-wiki-skill)'
export const DEFAULT_ENDPOINT = 'https://searchfragments.com/api/mcp'
export const PROTOCOL_VERSION = '2025-03-26'
export const PAGE = 25
export const MAX_NOTE_CHARS = 100_000
export const BLOCK_START = '<!-- search-fragments:start -->'
export const BLOCK_END = '<!-- search-fragments:end -->'
export const LIMIT_MESSAGE =
  'Search Fragments daily free limit reached; set SEARCH_FRAGMENTS_API_KEY or re-run tomorrow'
export const OVERSIZE_NOTICE =
  'This note is over the 100,000-character limit. Search Fragments reads at most 100,000 characters of a document. Shorten or split the page, then re-run the check.'
export const NOT_REACHABLE_NOTE =
  'Not reachable means this search reached nothing to continue from, not that it does not exist.'

const LABEL = {
  supported: 'Found',
  ORIGIN_OF_TRUTH: 'Found',
  REGISTRY_RECORD: 'Found',
  partially_supported: 'Leads',
  PARTIAL_ORIGIN: 'Leads',
  insufficient_evidence: 'Leads',
  unsupported: 'Contradicted',
  NOT_REACHABLE: 'Not reachable',
}

export const VERDICT_TAG = {
  Found: 'found',
  Leads: 'leads',
  Contradicted: 'contradicted',
  'Not reachable': 'not-reachable',
  'Not checked': 'not-checked',
}

export class LimitError extends Error {
  constructor(message = LIMIT_MESSAGE) {
    super(message)
    this.name = 'LimitError'
    this.isLimit = true
  }
}

export function endpointFromEnv(env = process.env) {
  return env.SEARCH_FRAGMENTS_URL || DEFAULT_ENDPOINT
}

export function isLimitSignal({ status, text, message, result } = {}) {
  if (status === 429) return true
  const blob = [text, message, result?.content?.[0]?.text, result?.message]
    .filter(Boolean)
    .join('\n')
  if (!blob) return false
  return /\[limit:|daily free limit|daily_limit_reached|quota_exceeded|rate_limited|capacity_reached|test_budget_exhausted|HTTP 429/i.test(
    blob,
  )
}

export function verdictLabelFor(element) {
  if (!element || element.status !== 'checked') return 'Not checked'
  return LABEL[element.verdict] ?? 'Not reachable'
}

export function isHttpUrl(url) {
  const raw = String(url || '').trim()
  if (!/^https?:\/\//i.test(raw)) return false
  try {
    const parsed = new URL(raw)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

export function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url || ''
  }
}

function clip(t, n = 80) {
  if (!t) return ''
  return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t
}

function oneLine(t) {
  return String(t || '').replace(/\s+/g, ' ').trim()
}

function escapeLink(t) {
  return String(t).replace(/([\[\]])/g, '\\$1')
}

export function webSources(evidence) {
  return (evidence ?? [])
    .filter((s) => s && isHttpUrl(s.url))
    .slice(0, 3)
    .map((s) => ({
      title: clip(s.title) || hostOf(s.url),
      url: String(s.url).trim(),
      quote: s.quote || '',
      host: hostOf(s.url),
    }))
}

export function mapElement(element) {
  const label = verdictLabelFor(element)
  return {
    text: element?.text || '',
    kind: element?.kind || 'claim',
    label,
    verdict: element?.verdict ?? null,
    status: element?.status ?? '',
    note: element?.stated_limits || element?.message || element?.basis || '',
    sources: webSources(element?.evidence),
  }
}

export function tally(points) {
  const counts = { Found: 0, Leads: 0, Contradicted: 0, 'Not reachable': 0, 'Not checked': 0 }
  for (const p of points) counts[p.label] = (counts[p.label] ?? 0) + 1
  return counts
}

export function stripVerdictBlock(original) {
  const text = String(original || '')
  const start = text.indexOf(BLOCK_START)
  const end = text.indexOf(BLOCK_END)
  if (start >= 0 && end > start) {
    const before = text.slice(0, start).replace(/\s*$/, '')
    const after = text.slice(end + BLOCK_END.length).replace(/^\s*/, '')
    if (!before) return after
    if (!after) return before + (before.endsWith('\n') ? '' : '\n')
    return `${before}\n\n${after}`
  }
  return text
}

export function formatVerdictBlock({ filePath, date, points }) {
  const counts = tally(points)
  const lines = [
    '## Checked by Search Fragments',
    '',
    `\`${filePath}\` · ${date}`,
    '',
    `Found ${counts.Found} · Leads ${counts.Leads} · Contradicted ${counts.Contradicted} · Not reachable ${counts['Not reachable']}`,
    '',
  ]
  for (const p of points) {
    const tag = VERDICT_TAG[p.label] || 'not-checked'
    lines.push(`- **${p.label}** #search-fragments #${tag}`)
    lines.push(`  ${oneLine(p.text)}`)
    if (p.note) lines.push(`  ${oneLine(p.note)}`)
    for (const s of p.sources) {
      const title = oneLine(s.title) || s.host || s.url
      const target = String(s.url).replace(/</g, '%3C').replace(/>/g, '%3E').replace(/\s/g, '%20')
      lines.push(`  - [${escapeLink(title)}](<${target}>) (${s.host})`)
      if (s.quote) lines.push(`    > ${oneLine(s.quote)}`)
    }
  }
  if (points.some((p) => p.label === 'Not reachable')) {
    lines.push('', NOT_REACHABLE_NOTE)
  }
  lines.push('', 'Checked with [Search Fragments](https://searchfragments.com).')
  return lines.join('\n')
}

export function upsertVerdictBlock(original, block) {
  const wrapped = `${BLOCK_START}\n${block}\n${BLOCK_END}`
  const text = String(original || '')
  const start = text.indexOf(BLOCK_START)
  const end = text.indexOf(BLOCK_END)
  if (start >= 0 && end > start) {
    return text.slice(0, start) + wrapped + text.slice(end + BLOCK_END.length)
  }
  const trimmed = text.replace(/\s*$/, '')
  return `${trimmed}\n\n${wrapped}\n`
}

function parseRpc(text) {
  try {
    return JSON.parse(text)
  } catch {
    const m = String(text || '').match(/data: (\{.*\})/)
    return m ? JSON.parse(m[1]) : null
  }
}

export function createMcpClient({
  fetchImpl = fetch,
  endpoint = endpointFromEnv(),
  apiKey = '',
  runTag = '',
} = {}) {
  let sessionId = ''
  let nextId = 1
  let initialized = false

  function headers() {
    const h = {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      'user-agent': USER_AGENT,
    }
    if (apiKey) h.authorization = `Bearer ${apiKey}`
    if (sessionId) h['mcp-session-id'] = sessionId
    if (runTag) h['x-sf-exclude-graph'] = '1'
    return h
  }

  async function rpc(method, params, { notification = false } = {}) {
    const body = notification
      ? { jsonrpc: '2.0', method, params }
      : { jsonrpc: '2.0', id: nextId++, method, params }
    const res = await fetchImpl(endpoint, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(body),
    })
    const sid = res.headers?.get?.('mcp-session-id') || res.headers?.get?.('Mcp-Session-Id')
    if (sid) sessionId = sid
    const text = await res.text()
    if (notification) return { status: res.status, text }
    const msg = parseRpc(text)
    if (isLimitSignal({ status: res.status, text, message: msg?.error?.message, result: msg?.result })) {
      throw new LimitError()
    }
    if (!msg) throw new Error(`Search Fragments: unexpected response (HTTP ${res.status})`)
    if (msg.error) throw new Error(`Search Fragments: ${msg.error.message}`)
    return { status: res.status, msg, text }
  }

  async function initialize() {
    if (initialized) return
    await rpc('initialize', {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: CLIENT_NAME, version: VERSION },
    })
    try {
      await rpc('notifications/initialized', {}, { notification: true })
    } catch {
      // Session still works if the notification is declined.
    }
    initialized = true
  }

  async function callTool(name, args) {
    await initialize()
    const { msg } = await rpc('tools/call', { name, arguments: args })
    const result = msg.result ?? {}
    if (result.isError) {
      const errText = result.content?.[0]?.text || 'Search Fragments: tool error'
      if (isLimitSignal({ text: errText, result })) throw new LimitError()
      throw new Error(errText)
    }
    const out = result.content?.[0]?.text ?? ''
    try {
      return JSON.parse(out)
    } catch {
      if (isLimitSignal({ text: out })) throw new LimitError()
      throw new Error(out || 'Search Fragments: empty result')
    }
  }

  async function scanDocument(document) {
    const all = []
    for (let offset = 0; ; offset += PAGE) {
      const args = { document, offset }
      if (runTag) args.run_tag = runTag
      const r = await callTool('scan_document', args)
      const elements = r.elements ?? []
      all.push(...elements)
      const extracted = r.counts?.extracted ?? 0
      if (offset + PAGE >= extracted || !elements.length) break
    }
    return all.map(mapElement)
  }

  return {
    initialize,
    callTool,
    scanDocument,
    get sessionId() {
      return sessionId
    },
  }
}

export function parseArgs(argv) {
  const args = {
    file: '',
    write: false,
    json: false,
    runTag: '',
    help: false,
  }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--write') args.write = true
    else if (a === '--json') args.json = true
    else if (a === '--help' || a === '-h') args.help = true
    else if (a === '--run-tag') {
      args.runTag = argv[i + 1] || ''
      i += 1
    } else if (a.startsWith('--run-tag=')) {
      args.runTag = a.slice('--run-tag='.length)
    } else if (!a.startsWith('--') && !args.file) {
      args.file = a
    }
  }
  return args
}

export function formatStdout(points) {
  const counts = tally(points)
  const lines = [
    `Found ${counts.Found} · Leads ${counts.Leads} · Contradicted ${counts.Contradicted} · Not reachable ${counts['Not reachable']}`,
    '',
  ]
  for (const p of points) {
    lines.push(`${p.label}  ${p.text}`)
    for (const s of p.sources) lines.push(`    ${s.title ? s.title + ' - ' : ''}${s.url}`)
  }
  if (points.some((p) => p.label === 'Not reachable')) {
    lines.push('', NOT_REACHABLE_NOTE)
  }
  return lines.join('\n')
}

export async function checkNote({
  text,
  filePath = 'stdin',
  write = false,
  json = false,
  runTag = '',
  env = process.env,
  fetchImpl = fetch,
  readFile = readFileSync,
  writeFile = writeFileSync,
  now = () => new Date(),
  stdout = (s) => process.stdout.write(s),
  stderr = (s) => process.stderr.write(s),
} = {}) {
  let original = text
  const fromStdin = !filePath || filePath === '-' || filePath === 'stdin'
  if (original == null) {
    if (fromStdin) original = readFile(0, 'utf8')
    else original = readFile(filePath, 'utf8')
  }

  if (original.length > MAX_NOTE_CHARS) {
    stderr(`${OVERSIZE_NOTICE}\n`)
    return { exitCode: 0, oversized: true, limited: false, points: [], text: original }
  }

  const body = stripVerdictBlock(original)
  const client = createMcpClient({
    fetchImpl,
    endpoint: endpointFromEnv(env),
    apiKey: env.SEARCH_FRAGMENTS_API_KEY || '',
    runTag,
  })

  let points
  try {
    points = await client.scanDocument(body)
  } catch (err) {
    if (err instanceof LimitError || err?.isLimit) {
      stderr(`${LIMIT_MESSAGE}\n`)
      return { exitCode: 0, oversized: false, limited: true, points: [], text: original }
    }
    throw err
  }

  const date = now().toISOString().slice(0, 10)
  const block = formatVerdictBlock({ filePath: fromStdin ? 'stdin' : filePath, date, points })
  const updated = upsertVerdictBlock(original, block)

  if (write) {
    if (fromStdin) stdout(updated.endsWith('\n') ? updated : `${updated}\n`)
    else writeFile(filePath, updated)
  }

  if (json) stdout(`${JSON.stringify(points, null, 2)}\n`)
  else if (!write || !fromStdin) {
    stdout(`${formatStdout(points)}\n`)
  }

  return { exitCode: 0, oversized: false, limited: false, points, text: updated }
}

function usage() {
  return [
    'Usage: node scripts/check-note.mjs <note-path | -> [--write] [--json] [--run-tag <tag>]',
    '',
    'Checks claims and citations in a wiki note against Search Fragments.',
    '  --write         insert or update the Checked by Search Fragments block',
    '  --json          print the mapped verdicts as JSON',
    '  --run-tag TAG   mark the run as a test (sends run_tag and x-sf-exclude-graph: 1)',
    '  -               read the note from stdin',
  ].join('\n')
}

async function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv)
  if (args.help || !args.file) {
    console.error(usage())
    process.exit(args.help ? 0 : 1)
  }
  const result = await checkNote({
    filePath: args.file,
    write: args.write,
    json: args.json,
    runTag: args.runTag,
  })
  process.exit(result.exitCode)
}

const invokedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href

if (invokedDirectly) {
  main().catch((err) => {
    console.error(err.message || String(err))
    process.exit(1)
  })
}
