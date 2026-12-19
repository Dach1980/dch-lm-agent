const assert = require('node:assert/strict')
const {mkdtempSync, rmSync} = require('node:fs')
const {tmpdir} = require('node:os')
const {join} = require('node:path')
async function test(grantPublic) {
  const signal = new AbortController().signal
  const url = 'https://github.com/owner/repo'
  const repo = {private: false, full_name: 'owner/repo', default_branch: 'main'}
  const revision = 'a'.repeat(40), tree = 'b'.repeat(40)
  const replies = (...items) => async (_, init) => {
    assert.equal(new Headers(init.headers).has('authorization'), false)
    const {status, body = {}} = items.shift()
    return new Response(JSON.stringify(body), {status})
  }
  for (const status of [401, 403, 404, 451]) {
    await assert.rejects(grantPublic(url, signal, replies({status})), /Нет доступа/)
  }
  const branch404 = replies({status: 200, body: repo}, {status: 404})
  await assert.rejects(grantPublic(url, signal, branch404), /Нет доступа/)
  await assert.rejects(grantPublic(url, signal, replies({status: 429})), /частоту/)
  const abort = new DOMException('cancelled', 'AbortError')
  await assert.rejects(grantPublic(url, signal, async () => {throw abort}), e => e === abort)
  const head = {sha: revision, commit: {tree: {sha: tree}}}
  const fetcher = replies({status: 200, body: repo}, {status: 200, body: head})
  assert.deepEqual(await grantPublic(url, signal, fetcher),
    {repo: 'owner/repo', branch: 'main', revision, tree})
  const wrong = 'https://github.com/Dach1980/ai-resources-dch-school'
  const right = 'https://github.com/Dach1980/ai-research-dch-school'
  const visited = []
  const schoolRead = async (input, init) => {
    assert.equal(new Headers(init.headers).has('authorization'), false)
    const {pathname} = new URL(input)
    visited.push(pathname)
    const json = value => new Response(JSON.stringify(value))
    if (pathname === '/repos/Dach1980/ai-resources-dch-school') return new Response('{}',{status:404})
    if (pathname === '/repos/Dach1980/ai-research-dch-school') return json({...repo,full_name:'Dach1980/ai-research-dch-school'})
    if (pathname === '/repos/Dach1980/ai-research-dch-school/commits/main') return json(head)
    assert.fail('Unexpected GitHub path: '+pathname)
  }
  await assert.rejects(grantPublic(wrong, signal, schoolRead), /Нет доступа.*Проверьте ссылку/)
  assert.deepEqual(visited, ['/repos/Dach1980/ai-resources-dch-school'])
  assert.deepEqual(await grantPublic(right, signal, schoolRead),
    {repo:'Dach1980/ai-research-dch-school',branch:'main',revision,tree})
  assert.deepEqual(visited.slice(1), ['/repos/Dach1980/ai-research-dch-school',
    '/repos/Dach1980/ai-research-dch-school/commits/main'])
}
module.exports = {test}
async function main() {
  const dir = mkdtempSync(join(tmpdir(), 'dch-public-grant-'))
  try {
    const outfile = join(dir, 'evidence.cjs')
    require('esbuild').buildSync({
      entryPoints: [join(__dirname, 'evidence.ts')], outfile,
      bundle: true, platform: 'node', format: 'cjs', target: 'node22'
    })
    await test(require(outfile).grantPublic)
    console.log('public grant smoke ok')
  } finally {
    rmSync(dir, {recursive: true, force: true})
  }
}
if (require.main === module) main().catch(e => {console.error(e); process.exitCode = 1})
