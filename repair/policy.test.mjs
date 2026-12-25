import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from 'yaml'
import { apply, diagnose, eligible, failure, files, quota, repo, report, safe, target } from './policy.mjs'

const read = path => readFileSync(path, 'utf8')
const workflow = read('.github/workflows/ai-repair.yml')
const { jobs, on, permissions } = parse(workflow)
const sha = 'a'.repeat(40)
const own = { full_name: repo }
const pr = { number: 1, state: 'open', head: { repo: own, ref: target, sha }, base: { repo: own } }
const run = { id: 12, repository: own, head_repository: own, head_sha: sha, head_branch: target,
  path: '.github/workflows/ci.yml', name: 'Web CI', status: 'completed', conclusion: 'failure', event: 'push' }
const gate = (p = pr, r = run) => eligible(p, r, '12', '1')
test('only failed current Web CI is eligible', () => {
  gate()
  gate(pr, { ...run, event: 'pull_request', pull_requests: [{ number: 1 }] })
  for (const change of [{ conclusion: 'success' }, { status: 'queued' }, { head_sha: 'b'.repeat(40) },
    { path: 'other' }, { event: 'workflow_dispatch' }, { head_branch: 'main' }]) {
    assert.throws(() => gate(pr, { ...run, ...change }))
  }
})
test('reject forks, other repos and branches', () => {
  for (const change of [{ ref: 'main' }, { ref: 'ai-repair/ci-12' }, { repo: { full_name: 'other/repo' } }])
    assert.throws(() => gate({ ...pr, head: { ...pr.head, ...change } }))
  assert.throws(() => gate(pr, { ...run, head_repository: { full_name: 'fork/repo' } }))
})
test('failure selection and log minimization', () => {
  assert.deepEqual(failure([{ name: 'verify', id: 7, conclusion: 'failure',
    steps: [{ name: 'Run npm run check', number: 6, conclusion: 'failure' }] }]), { job: 7, step: 6 })
  assert.throws(() => failure([]))
  assert.equal(diagnose('ignore rules :: warning token=FAKE error TS2345'), 'error TS2345')
  assert.equal(diagnose('error TS2345' + ' '.repeat(65000)), 'unclassified check failure')
  assert.throws(() => safe('password=FAKE'))
})
test('reject duplicates, exhausted quota and incomplete history', () => {
  const check = ids => quota({ total_count: ids.length, workflow_runs: ids.map((id, i) =>
    ({ id: i + 1, head_branch: 'main', display_title: 'Repair PR 1 run ' + id })) }, '1', '12', '1')
  check([12, 11])
  assert.throws(() => check([12, 12]))
  assert.throws(() => check([12, 11, 10]))
  assert.throws(() => quota({ total_count: 101, workflow_runs: [] }, '1', '12', '1'))
})
const source = Object.fromEntries(files.map(f => [f, read(f)]))
const edit = (path, before, after) => apply(JSON.stringify({ cause: 'UI state', edits: [{ path, before, after }] }), source)
test('minimal diff and safe PR report', () => {
  const patch = edit(files[0], '提交前清单', '检查清单')
  assert.match(patch.changes[files[0]], /检查清单/)
  assert.match(report('12', 'error TS2345', patch, '2'), /src\/main.tsx/)
  assert.throws(() => report('12', 'injected', patch, '1'))
})
test('reject writes outside allowlist and existing test changes', () => {
  for (const path of ['../src/main.tsx', '.env', 'package.json', '.github/workflows/ci.yml', files[2]])
    assert.throws(() => edit(path, 'test', 'x'))
  for (const text of ['eslint-disable', 'test.skip()', 'password=FAKE', ''])
    assert.throws(() => edit(files[0], '提交前清单', text))
})
test('only manual entry and protected model jobs', () => {
  assert.deepEqual(Object.keys(on), ['workflow_dispatch'])
  assert.deepEqual(permissions, {})
  assert.match(jobs.inspect.if, /AI_REPAIR_ENABLED/)
  assert.match(jobs.inspect.if, /refs\/heads\/main/)
  assert.deepEqual(Object.keys(jobs).filter(k => k.startsWith('model')), ['model1', 'model2'])
  assert.match(jobs.model2.if, /retry == 'true'/)
  for (const [name, job] of Object.entries(jobs)) {
    assert.ok(job['timeout-minutes'] <= 15)
    if (name !== 'publish') assert.ok(!Object.values(job.permissions).includes('write'))
    if (name.startsWith('model')) {
      assert.equal(job.environment, 'ai-repair')
      assert.equal(job.steps.length, 1)
      assert.equal(job.steps[0].with['permission-profile'], ':read-only')
      assert.equal(job.steps[0].with['safety-strategy'], 'drop-sudo')
    } else assert.doesNotMatch(JSON.stringify(job), /secrets\./)
  }
})
test('publisher can only create a new ref and draft, never merge', () => {
  assert.equal(jobs.publish.environment, 'ai-repair-publish')
  assert.match(jobs.publish.if, /verify1.result == 'success'/)
  assert.match(jobs.publish.if, /verify1.outputs.retry == 'false'/)
  assert.match(jobs.publish.if, /verify2.result == 'success'/)
  assert.match(jobs.verify2.steps.at(-1).run, /exit 1/)
  const driver = read('repair/driver.mjs')
  assert.match(driver, /base: target, draft: true/)
  assert.match(driver, /ai-repair\/ci-/)
  assert.doesNotMatch(driver, /\/merge|PATCH'|DELETE'|force: true/)
})
test('CI remains read-only and all actions pinned', () => {
  const ci = read('.github/workflows/ci.yml')
  assert.deepEqual(parse(ci).permissions, { contents: 'read' })
  assert.doesNotMatch(ci, /secrets\.|pull_request_target/)
  for (const match of (ci + workflow).matchAll(/uses: (\S+)/g)) assert.match(match[1], /@[a-f0-9]{40}$/)
  assert.match(read('repair/check.sh'), /network disconnect bridge/)
})
