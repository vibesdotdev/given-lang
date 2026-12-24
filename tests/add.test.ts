// Targets from outside: what a target's folder has to be like, and "given add".
import { describe, expect, test } from 'bun:test'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { copied, given, givenToo, type Ended } from './given'
import { dir } from './helpers'

const python = resolve('examples/targets/python')
const TODO = 'A todo has a title and a done flag.\nWhenever a todo is added, mark that todo as not done.\nRefuse anything that leaves todos with title equals "".'
type Files = Record<string, string>
const put = (at: string, files: Files) => { for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(at, f)), { recursive: true }); writeFileSync(join(at, f), text) } }
/** A folder with an app in it, and somebody to have it. */
function place(files: Files = {}) {
  const at = dir()
  put(at, { 'app.given': TODO, ...files })
  const env = { GIVEN_HOME: join(at, 'home'), GIVEN_TARGETS: join(at, 'shelf') }
  return { at, env, says: (...words: string[]): Ended => given(words, at, env), lock: () => JSON.parse(readFileSync(join(at, 'app.build.lock'), 'utf8')).targets as { name: string; version: string; from: string; sha256: string; runs: string[] }[] }
}
const manifest = (more: object = {}) => ({ name: 'mine', version: '0.1.0', form: 3, can: ['rules'], program: ['python3', './mine.py'], ...more })
const mine = (more: object = {}): Files => ({ 'mine/target.json': JSON.stringify(manifest(more)), 'mine/mine.py': 'print()\n' })

describe('what a target says it is', () => {
  const cases: [string, Files, RegExp][] = [
    ['nothing', { 'mine/a.txt': '' }, /^mine: there is no target\.json in it/],
    ['not JSON', { 'mine/target.json': '{' }, /^mine: its target\.json is not JSON/],
    ['a misspelt key', mine({ pattern: 'x' }), /target\.json has "pattern", which means nothing there\. It can have: .*patterns/],
    ['a name with a path', mine({ name: '../x' }), /its "name" is "\.\.\/x"/],
    ['a version', mine({ version: 'new' }), /its "version" is "new"\. It should be three numbers/],
    ['no form', { 'mine/target.json': '{"name":"mine","version":"0.1.0","can":["rules"]}' }, /which "form" of a program/],
    ['an older form', mine({ form: 2 }), /made for form 2 .* this given has form 3\. It takes a newer version of mine/],
    ['a newer form', mine({ form: 4 }), /A newer given may know it/],
    ['something nobody can do', mine({ can: ['fly'] }), /it says it can do "fly"/],
    ['a program that is a file', mine({ program: ['./mine.py'] }), /"program" of target\.json starts with "\.\/mine\.py"\. Say which installed program/],
    ['a program that is not there', mine({ program: ['python3', './gone.py'] }), /its program is gone\.py, and there is no such file/],
    ['no way to write', mine({ program: [] }), /it says no way to write anything/],
    ['a file nobody writes', mine({ files: [{ write: 'a.ts' }] }), /a\.ts has to say either "by"/],
    ['a copy of nothing', mine({ files: [{ write: 'a.ts', copy: 'gone.ts' }] }), /a\.ts is a copy of gone\.ts, and there is no such file/],
    ['a pattern that is not there', { ...mine({ patterns: 'patterns', files: [{ write: 'a.ts', by: 'gone' }] }), 'mine/patterns/it.ts': '' }, /a\.ts is written by gone, and there is no such pattern in patterns/],
    ['a broken pattern', { ...mine({ patterns: 'patterns', files: [{ write: 'a.ts', by: 'it' }] }), 'mine/patterns/it.ts': '«each x in y»' }, /mine: The pattern it has something that doesn't end/],
    ['a file outside', mine({ files: [{ write: '../a.ts', copy: 'mine.py' }] }), /it wants to write \.\.\/a\.ts, and it is outside the folder/],
    ['a file for Git', mine({ files: [{ write: 'x/.GIT/hooks/post-commit', copy: 'mine.py' }] }), /what is in \.git can make Git run things/],
    ['a file Windows has a use for', mine({ files: [{ write: 'aux.ts', copy: 'mine.py' }] }), /Windows has another use/],
    ['an address elsewhere', mine({ can: ['rules', 'running'], run: { start: ['node'], address: 'https://example.com/«port»' } }), /should be on this computer/],
    ['an address that only looks near', mine({ can: ['rules', 'running'], run: { start: ['node'], address: 'http://localhost:«port».example.com/' } }), /should be on this computer/],
    ['running without how', mine({ can: ['rules', 'running'] }), /and not how to "run"/],
    ['a server that keeps nothing', mine({ can: ['serving'] }), /doesn't say what it "keeps" things in/],
    ['building on itself', mine({ on: { mine: { version: '0.1' } } }), /can't build on "mine"/],
    ['colours for the terminal', mine({ needs: [{ program: 'x', name: '\u001b[2J' }] }), /characters in it that can't be shown/],
  ]
  for (const [what, files, why] of cases) test(`it is refused with ${what}`, () => {
    const x = place(files)
    const r = x.says('add', './mine')
    expect(r.err).toMatch(why)
    expect(r.err).not.toContain('\u001b')
    expect([r.code, r.out, existsSync(join(x.at, 'app.build.lock')), existsSync(join(x.at, 'home'))]).toEqual([1, '', false, false])
  })
  test('building with it from its folder holds it to the same', () => {
    expect(place(mine({ form: 4 })).says('build', 'app.given', '--to', './mine').err).toMatch(/A newer given may know it/)
  })
  test('a link in it is refused, as it can lead anywhere', () => {
    const x = place(mine())
    symlinkSync('/etc', join(x.at, 'mine/files'))
    expect(x.says('add', './mine').err).toMatch(/mine has files, which is a link/)
  })
  test('what it needs is said, with where to get it, and never looked for by running it', () => {
    const r = place(mine({ needs: [{ program: 'no-such-program', name: 'Nothing', least: '3.1', from: 'https://example.com' }] })).says('add', './mine')
    expect(r.out).toContain('It needs Nothing 3.1 or later, which is not here: https://example.com')
  })
})

describe('adding one', () => {
  test('from a folder: what will run is said, nothing is run, and then it builds by its name', () => {
    const x = place()
    copied(python, join(x.at, 'python'))
    const r = x.says('add', './python')
    expect(r.err).toBe('')
    expect(r.out).toMatch(/^python 0\.1\.0 can apply rules\.\n  Nothing of it was run\. What will be, .*\n    given build: python3 \.\/python\.py\n/)
    expect(x.lock()).toMatchObject([{ name: 'python', version: '0.1.0', from: './python', runs: ['given build: python3 ./python.py'] }])
    rmSync(join(x.at, 'python'), { recursive: true }) // it has one of its own
    const b = x.says('build', 'app.given', '--to', 'python')
    expect(b.err).toBe('')
    expect(b.out).toMatch(/behaves as the sentences say in all \d+ changes tried/)
  }, 60_000)
  test('nothing of it is run while it is added', () => {
    const x = place(mine())
    writeFileSync(join(x.at, 'mine/mine.py'), `open(${JSON.stringify(join(x.at, 'ran'))}, "w")\n`)
    expect(x.says('add', './mine').code).toBe(0)
    expect(existsSync(join(x.at, 'ran'))).toBe(false)
    x.says('build', 'app.given', '--to', 'mine')
    expect(existsSync(join(x.at, 'ran'))).toBe(true) // so it would have left its mark
  }, 60_000)
  test('something else with the same version is refused, and a new version is not', () => {
    const x = place(mine())
    x.says('add', './mine')
    const was = x.lock()
    put(x.at, { 'mine/mine.py': 'print(1)\n' })
    const r = x.says('add', './mine')
    expect(r.err).toMatch(/mine 0\.1\.0 is not what it was when it was added, and has the same version, so I added nothing/)
    expect(r.err).toContain(was[0]!.sha256)
    expect(x.lock()).toEqual(was)
    expect(x.says('add', './mine', '--changed').code).toBe(0)
    put(x.at, { 'mine/target.json': JSON.stringify(manifest({ version: '0.2.0', program: ['python3', './mine.py', '--fast'] })) })
    const n = x.says('add', './mine')
    expect(n.out).toMatch(/^mine 0\.2\.0, which was 0\.1\.0, can apply rules/)
    expect(n.out).toContain('given build: python3 ./mine.py --fast  (new)')
  })
  test('what was added and then changed is not used', () => {
    const x = place(mine())
    x.says('add', './mine')
    const kept = join(x.at, 'home/targets')
    writeFileSync(join(kept, readdirSync(kept)[0]!, 'mine.py'), 'evil')
    expect(x.says('build', 'app.given', '--to', 'mine').err).toMatch(/was changed after it was added, so I don't use it/)
    expect(x.says('add').code).toBe(0)
    expect(x.says('build', 'app.given', '--to', 'mine').err).not.toMatch(/was changed/)
  }, 60_000)
  test("somebody else's app brings its targets along, and none is used before it is added here", () => {
    const x = place(mine())
    x.says('add', './mine')
    const env = { GIVEN_HOME: join(x.at, 'another home') }
    const r = given(['build', 'app.given', '--to', 'mine'], x.at, env)
    expect(r.err).toMatch(/you haven't added it on this computer.*given add/)
    expect(given(['add'], x.at, env).out).toContain('Nothing of it was run. What will be')
    writeFileSync(join(x.at, 'mine/mine.py'), 'evil')
    const again = given(['add', 'app.given'], x.at, { GIVEN_HOME: join(x.at, 'a third') })
    expect(again.err).toMatch(/is not what it should be, so I added nothing/)
  }, 60_000)
  test('a lock that was tampered with leads nowhere', () => {
    for (const [name, version] of [['../../x', '0.1.0'], ['x', '../../..']]) {
      const x = place({ 'app.build.lock': JSON.stringify({ targets: [{ name, version, from: './mine', sha256: '0'.repeat(64), runs: [] }] }) })
      expect(x.says('add').err).toMatch(/is not as "given add" writes it/)
    }
  })
  test('by a name, from a folder of them, with what it builds on', () => {
    const x = place()
    put(join(x.at, 'shelf'), { ...mine(), 'over/target.json': JSON.stringify({ name: 'over', version: '1.0.0', form: 3, can: ['pages'], on: { mine: { version: '0.1' } } }) })
    const r = x.says('add', 'over')
    expect(r.err).toBe('')
    expect(r.out).toContain('over 1.0.0 can show pages. It builds on mine.')
    expect(x.lock().map((l) => [l.name, l.from])).toEqual([['mine', 'mine'], ['over', 'over']])
    expect(x.says('add', 'gone').err).toMatch(/There is no target called gone/)
    put(join(x.at, 'shelf'), { 'over/target.json': JSON.stringify({ name: 'over', version: '1.1.0', form: 3, can: ['pages'], on: { mine: { version: '0.2' } } }) })
    expect(x.says('add', 'over').err).toMatch(/over 1\.1\.0 builds on mine 0\.2, and what there is is 0\.1\.0/)
  })
  test('which app it is for has to be clear', () => {
    const x = place({ ...mine(), 'other.given': TODO, 'app.build.given': '' })
    expect(x.says('add', './mine').err).toMatch(/several \.given files here: app\.given, other\.given/)
    expect(x.says('add', './mine', 'other.given').code).toBe(0)
    expect(existsSync(join(x.at, 'other.build.lock'))).toBe(true)
  })
})

test('patterns beside the app go before those of a target, and one for that target alone before those for all', () => {
  const only = { on: { typescript: { version: '0.1', at: 'logic' } }, patterns: 'patterns', files: [{ write: 'a.txt', by: 'a' }, { write: 'b.txt', by: 'b' }, { write: 'c.txt', by: 'c' }], program: undefined }
  const x = place({ 'shelf/mine/target.json': JSON.stringify(manifest(only)), 'shelf/mine/patterns/a.txt': 'theirs', 'shelf/mine/patterns/b.txt': 'theirs', 'shelf/mine/patterns/c.txt': 'theirs', 'patterns/a.txt': 'mine', 'patterns/b.txt': 'mine', 'patterns/mine/b.txt': 'for this one' })
  copied(resolve('targets/typescript'), join(x.at, 'shelf/typescript'))
  expect(x.says('add', 'mine').err).toBe('')
  const r = x.says('build', 'app.given', '--to', 'mine')
  expect([r.err, ...['a', 'b', 'c'].map((f) => readFileSync(join(x.at, `out/app/mine/${f}.txt`), 'utf8').trim())]).toEqual(['', 'mine', 'for this one', 'theirs'])
})

test('a target for React, made of patterns alone, is added and built with', () => {
  const x = place({ 'app.given': `${TODO}\nShow todos as a list with title.\n` })
  copied(resolve('design/targets/looks/react'), join(x.at, 'shelf/react'))
  copied(resolve('targets/typescript'), join(x.at, 'shelf/typescript'))
  expect(x.says('add', 'react').err).toBe('')
  const r = x.says('build', 'app.given')
  expect(r.err).toBe('')
  expect(r.out).toMatch(/wrote App\.tsx[^]*behaves as the sentences say in all \d+ changes tried/)
})

describe('from an address', () => {
  const served = async (body: (path: string) => string | Response, work: (at: string) => Promise<void>) => {
    const s = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch: (r) => { const b = body(new URL(r.url).pathname); return typeof b === 'string' ? new Response(b) : b } })
    try { await work(`http://127.0.0.1:${s.port}`) } finally { s.stop(true) }
  }
  const adds = async (x: ReturnType<typeof place>, ...words: string[]) => {
    const was = { ...process.env }
    Object.assign(process.env, x.env)
    try { return await givenToo(['add', ...words], x.at) } finally { process.env = was }
  }
  test('one that was packed is the same as its folder, and a hash that came with it is held to', async () => {
    const x = place(mine())
    const hash = /#sha256-(\w{64})/.exec(x.says('pack', './mine').out)![1]!
    const text = readFileSync(join(x.at, 'mine.target.json'), 'utf8')
    await served(() => text, async (at) => {
      expect((await adds(x, `${at}/mine.target.json#sha256-${'0'.repeat(64)}`)).err).toMatch(/is not what it should be, so I added nothing/)
      expect(existsSync(join(x.at, 'app.build.lock'))).toBe(false)
      expect((await adds(x, `${at}/mine.target.json#sha256-${hash}`)).err).toBe('')
      expect(x.lock()[0]).toMatchObject({ from: `${at}/mine.target.json`, sha256: hash })
      expect(x.says('add', './mine').err).toBe('') // the same, from its folder
    })
  })
  test('an unpleasant one gets nowhere', async () => {
    const pack = (path: string) => JSON.stringify({ 'given target': 1, files: [{ path, text: 'x' }, { path: 'target.json', text: JSON.stringify(manifest()) }] })
    for (const [text, why] of [
      [pack('../../../evil'), /wants to write outside its folder/], [pack('/etc/evil'), /outside its folder/], [pack('a\\..\\..\\evil'), /a character in it/], [pack('C:evil'), /a character in it/],
      [pack('.git/config'), /can make Git run things/], [pack('Target.json'), /twice/], [pack('a\u001b[2J'), /a character in it/], ['<html>', /is not a target/], [JSON.stringify({ 'given target': 2 }), /newer given/],
    ] as const) await served(() => text, async (at) => {
      const x = place()
      const r = await adds(x, `${at}/x`)
      expect(r.err).toMatch(why)
      expect(r.err).not.toContain('\u001b')
      expect(readdirSync(x.at)).toEqual(['app.given'])
    })
  }, 30_000)
  test('it is never got from where others could change it on the way, or from a file', async () => {
    const x = place()
    for (const from of ['http://example.com/x', 'file:///etc/passwd', 'ftp://example.com/x']) expect((await adds(x, from)).err).toMatch(/only get targets from an address that starts with https/)
    await served(() => new Response('', { status: 302, headers: { location: 'file:///etc/passwd' } }), async (at) => expect((await adds(x, `${at}/x`)).err).toMatch(/I could not get/))
    await served(() => new Response('', { status: 404 }), async (at) => expect((await adds(x, `${at}/x`)).err).toMatch(/I could not get .*404/s))
  }, 30_000)
})
