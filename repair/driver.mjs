import { ok } from 'node:assert/strict'
import { appendFileSync, writeFileSync, readFileSync, lstatSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { Buffer } from 'node:buffer'
import process from 'node:process'
/* global fetch, URL */
import { budgetAuthorized, eligible, quota, decimal, diagnose, failure, files, repo, target, apply, report, safe } from './policy.mjs'

const e = process.env
const { RUN: id, PR: number, SHA: sha, PATCH: raw } = e
const output = (key, value) => {
  ok(!/[\r\n]/.test(String(value)))
  appendFileSync(e.GITHUB_OUTPUT, key + '=' + value + '\n')
}
const summary = s => appendFileSync(e.GITHUB_STEP_SUMMARY, s + '\n')
async function api(path, body, logs = false) {
  const res = await fetch('https://api.github.com/repos/' + repo + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + e.GH_TOKEN, 'Content-Type': 'application/json' },
    redirect: logs ? 'manual' : 'error',
    body: body && JSON.stringify(body)
  })
  if (!logs) {
    ok(res.ok)
    return res.json()
  }
  ok(res.status === 302)
  const url = new URL(res.headers.get('location'))
  ok(url.protocol === 'https:' && !url.username && !url.password &&
    (url.hostname.endsWith('.blob.core.windows.net') || url.hostname.endsWith('.actions.githubusercontent.com')))
  const log = await fetch(url, { redirect: 'error' })
  ok(log.ok)
  let tail = '', bytes = 0
  for await (const chunk of log.body) {
    bytes += chunk.length
    ok(bytes <= 8000000)
    tail = (tail + Buffer.from(chunk).toString()).slice(-64000)
  }
  return diagnose(tail)
}

async function sourceAt(ref) {
  const tree = await api('/git/trees/' + ref + '?recursive=1')
  ok(!tree.truncated)
  const source = {}
  for (const path of files) {
    const item = tree.tree.find(f => f.path === path)
    ok(item?.mode === '100644' && item.size < 16000)
    const blob = await api('/git/blobs/' + item.sha)
    source[path] = safe(Buffer.from(blob.content, 'base64').toString())
  }
  return source
}

async function inspect() {
  ok(decimal(id) && decimal(number))
  const pr = await api('/pulls/' + number)
  const run = await api('/actions/runs/' + id)
  eligible(pr, run, id, number)
  return run.head_sha
}

async function main() {
  ok(e.GITHUB_REPOSITORY === repo && e.GITHUB_REF === 'refs/heads/main' &&
    e.GITHUB_EVENT_NAME === 'workflow_dispatch' && e.GITHUB_RUN_ATTEMPT === '1')
  if (process.argv[2] === 'inspect') {
    if (!budgetAuthorized) {
      summary('Paid calls blocked. No enforceable budget authorization.')
      process.exitCode = 1
      return
    }
    const ref = await inspect()
    quota(await api('/actions/workflows/ai-repair.yml/runs?per_page=100'), e.GITHUB_RUN_ID, id, number)
    const { job, step } = failure((await api('/actions/runs/' + id + '/jobs')).jobs)
    const problem = await api('/actions/jobs/' + job + '/logs', null, true)
    const source = await sourceAt(ref)
    output('sha', ref)
    output('problem', problem)
    output('context', JSON.stringify({ problem, source }))
    summary('Web CI #' + id + ' / verify #' + job + ' / step ' + step + ' — ' + problem)
    return
  }
  if (process.argv[2] === 'apply') {
    const git = (...args) => execFileSync('git', ['-C', 'candidate', ...args], { encoding: 'utf8' }).trim()
    ok(git('rev-parse', 'HEAD') === sha && !git('status', '--porcelain'))
    git('diff', '--exit-code')
    const source = {}
    for (const path of files) {
      ok(lstatSync('candidate/' + path.split('/')[0]).isDirectory())
      ok(lstatSync('candidate/' + path).isFile())
      source[path] = readFileSync('candidate/' + path, 'utf8')
    }
    const { changes } = apply(raw, source)
    for (const [path, contents] of Object.entries(changes)) writeFileSync('candidate/' + path, contents)
    git('diff', '--check')
    ok(git('diff', '--name-only') === Object.keys(changes).sort().join('\n'))
    return
  }
  ok(budgetAuthorized && process.argv[2] === 'publish' && await inspect() === sha)
  const patch = apply(raw, await sourceAt(sha))
  const body = report(id, e.PROBLEM, patch, e.ATTEMPT)
  const branch = 'ai-repair/ci-' + id
  const tree = await api('/git/trees', {
    base_tree: (await api('/git/commits/' + sha)).tree.sha,
    tree: Object.entries(patch.changes).map(([path, content]) =>
      ({ path, content, mode: '100644', type: 'blob' }))
  })
  const message = 'Repair Web CI run ' + id
  const commit = await api('/git/commits', { message, tree: tree.sha, parents: [sha] })
  const diff = await api('/compare/' + sha + '...' + commit.sha)
  ok(diff.files.length === Object.keys(patch.changes).length &&
    diff.files.every(f => f.status === 'modified' && Object.hasOwn(patch.changes, f.filename)))
  ok(await inspect() === sha)
  await api('/git/refs', { ref: 'refs/heads/' + branch, sha: commit.sha })
  const pr = await api('/pulls', { title: message, body, head: branch, base: target, draft: true })
  summary('Created draft PR #' + pr.number)
}

main().catch(() => {
  summary('Repair stopped. Check eligibility, quota, permissions and patch policy. Raw data withheld.')
  process.exitCode = 1
})
