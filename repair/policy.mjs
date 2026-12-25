import { Buffer } from 'node:buffer'
import { ok } from 'node:assert/strict'

export const repo = 'sunmaster1017/sunmaster-ressource'
export const target = 'dev/web-foundation'
// No live model work until a separately reviewed, enforceable budget exists.
export const budgetAuthorized = false
export const files = ['src/main.tsx', 'src/style.css', 'tests/checklist.spec.ts']
export const causes = ['type mismatch', 'lint error', 'build error', 'UI state', 'test coverage']
export const decimal = v => /^[1-9]\d{0,14}$/.test(v)
export function eligible(pr, run, id, number) {
  ok(decimal(id) && decimal(number) && String(pr.number) === number)
  ok(pr.state === 'open' && !pr.merged && pr.base.repo.full_name === repo && pr.base.ref === 'main')
  ok(pr.head.repo.full_name === repo && pr.head.ref === target)
  ok(run.repository.full_name === repo && run.head_repository.full_name === repo)
  ok(String(run.id) === id && run.head_branch === target && run.head_sha === pr.head.sha)
  ok(/^[a-f0-9]{40}$/.test(run.head_sha))
  ok(run.path === '.github/workflows/ci.yml' && run.name === 'Web CI')
  ok(run.status === 'completed' && run.conclusion === 'failure')
  ok(run.event === 'push' || (run.event === 'pull_request' &&
    run.pull_requests.some(p => p.number === pr.number)))
}

export function quota(history, current, id, number) {
  ok([current, id, number].every(decimal))
  ok(history.total_count <= 100 && history.total_count === history.workflow_runs.length)
  const rows = history.workflow_runs.filter(r => r.head_branch === 'main')
  const title = 'Repair PR ' + number + ' run ' + id
  ok(rows.every(r => /^Repair PR [1-9]\d{0,14} run [1-9]\d{0,14}$/.test(r.display_title)))
  ok(rows.some(r => String(r.id) === current && r.display_title === title))
  const prior = rows.filter(r => String(r.id) !== current)
  ok(!prior.some(r => r.display_title.endsWith(' run ' + id)))
  ok(prior.filter(r => r.display_title.startsWith('Repair PR ' + number + ' ')).length < 2)
}

export function failure(jobs) {
  const job = jobs.find(j => j.name === 'verify' && j.conclusion === 'failure')
  const step = job?.steps.find(s => s.conclusion === 'failure')
  ok(step?.name === 'Run npm run check' && decimal(job.id))
  return { job: job.id, step: step.number }
}

// Never forward arbitrary text from a log, including apparent instructions.
export function diagnose(raw) {
  const sample = raw.slice(-64000)
  const code = sample.match(/\berror TS\d{4,5}\b/)?.[0]
  if (code) return code
  if (/eslint|no-unused-vars/i.test(sample)) return 'lint error'
  if (/failed to build|build failed/i.test(sample)) return 'build error'
  if (/playwright|expect\(/i.test(sample)) return 'browser test failure'
  return 'unclassified check failure'
}

export function safe(text) {
  ok(typeof text === 'string' && Buffer.byteLength(text) <= 16000)
  ok(!/sk-[\w-]{12}|gh[pousr]_|github_pat_|private key|(?:token|password|secret|api[_-]?key)\s*[:=]|[\w+/=-]{48,}|::|[\u202a-\u202e\u2066-\u2069]/i.test(text))
  return text
}

export function apply(raw, source) {
  ok(Buffer.byteLength(raw) <= 5000)
  const proposal = JSON.parse(raw)
  ok(Object.keys(proposal).sort().join() === 'cause,edits')
  const { cause, edits } = proposal
  ok(causes.includes(cause) && Array.isArray(edits) && edits.length >= 1 && edits.length <= 3)
  const changes = {}
  for (const edit of edits) {
    ok(Object.keys(edit).sort().join() === 'after,before,path')
    const { path, before, after } = edit
    ok(files.includes(path) && !Object.hasOwn(changes, path))
    const original = safe(source[path])
    safe(before)
    safe(after)
    ok(after.trim() && after !== before && after.length <= 1500 && before.length <= 600)
    ok(!/eslint|@ts-|\.skip|\.only|\.fixme|\.fail\(|process|globalThis|child_process|eval\b|fetch\b|https?:|import\b|require\b|document\.cookie|localStorage|accessToken|console\.|workflow|GITHUB_/i.test(after))
    if (path.startsWith('tests/')) {
      ok(before === '' && /^test\('/.test(after) && after.includes('await expect('))
      changes[path] = original + '\n' + after + '\n'
    } else {
      ok(before.trim() && original.split(before).length === 2)
      changes[path] = original.replace(before, () => after)
    }
    safe(changes[path])
  }
  return { cause, changes }
}

export function report(id, problem, patch, attempt) {
  ok(decimal(id) && ['1', '2'].includes(attempt))
  ok(/^error TS\d{4,5}$|^(lint error|build error|browser test failure|unclassified check failure)$/.test(problem))
  return [
    'Original Web CI failure #' + id + ' — ' + problem,
    'AI diagnosis (review required) — ' + patch.cause,
    'Files — ' + Object.keys(patch.changes).join(', '),
    'Attempt ' + attempt + ' passed npm ci, Chromium install, typecheck, lint, build and tests.',
    'Outstanding — human review of behavior, security and test coverage. No automatic merge.'
  ].join('\n\n')
}
