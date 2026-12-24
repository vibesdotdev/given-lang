// Targets from outside: what a target's folder has to be like, and "given add".
import { describe, expect, test } from 'bun:test'
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { ask, copied, given, givenToo, program, type Ended } from './given'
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
    ['an older form', mine({ form: 2 }), /made for form 2 .* this given has forms 3 and 4\. It takes a newer version of mine/],
    ['a newer form', mine({ form: 5 }), /A newer given may know it/],
    ['something nobody can do', mine({ can: ['fly'] }), /it says it can do "fly"/],
    ['a program that is a file', mine({ program: ['./mine.py'] }), /"program" of target\.json starts with "\.\/mine\.py"\. Say which installed program/],
    ['another way to run nothing', mine({ otherwise: [{ needs: ['sh'], program: ['deno', 'run', './mine.py'] }] }), /"otherwise" is another way to run its "program"/],
    ['a program that is not there', mine({ program: ['python3', './gone.py'] }), /its program is gone\.py, and there is no such file/],
    ['no way to write', mine({ program: [] }), /it says no way to write anything/],
    ['a file nobody writes', mine({ files: [{ write: 'a.ts' }] }), /a\.ts has to say either "by"/],
    ['a copy of nothing', mine({ files: [{ write: 'a.ts', copy: 'gone.ts' }] }), /a\.ts is a copy of gone\.ts, and there is no such file/],
    ['a way to show a list without its pattern', { ...mine({ program: undefined, patterns: 'patterns', ways: { 'component.list': ['tiles'] }, files: [{ write: 'a.ts', by: 'it' }] }), 'mine/patterns/it.ts': '' }, /it says it can show a list as tiles, and there is no pattern component\.list\.tiles/],
    ['a way that no sentence can say', mine({ ways: { 'component.list': ['big, bright'] } }), /"big, bright" can't be a way to show a list/],
    ['a pattern that is not there', { ...mine({ patterns: 'patterns', files: [{ write: 'a.ts', by: 'gone' }] }), 'mine/patterns/it.ts': '' }, /a\.ts is written by gone, and there is no such pattern in patterns/],
    ['a broken pattern', { ...mine({ patterns: 'patterns', files: [{ write: 'a.ts', by: 'it' }] }), 'mine/patterns/it.ts': '«each x in y»' }, /mine: The pattern it has something that doesn't end/],
    ['how many changes it is tried with', mine({ most: 0 }), /"most" should be how many changes it is tried with at most, such as 1000/],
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
    expect(place(mine({ form: 5 })).says('build', 'app.given', '--to', './mine').err).toMatch(/A newer given may know it/)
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

test('an added target made for form 3 is refused where sentences are about more than one page, and leaves nothing out', () => {
  const x = place({ 'app.given': `${TODO}\nShow todos as a list with title.\nShow a page called "About" at "/about".\nPut todos on the page "About".\n`, ...mine({ can: ['rules', 'pages'], program: ['node', './it.mjs'] }), 'mine/it.mjs': "console.log(JSON.stringify({ files: [{ path: 'a.txt', text: 'x' }] }))" })
  copied(resolve('design/targets/looks/react'), join(x.at, 'shelf/react'))
  copied(resolve('targets/typescript'), join(x.at, 'shelf/typescript'))
  for (const [what, from] of [['react', 'react'], ['mine', './mine']] as const) {
    expect(x.says('add', from).err).toBe('')
    const r = x.says('build', 'app.given', '--to', what)
    expect(r.err).toMatch(new RegExp(`Pages by the target ${what} can't have these yet, so nothing was written:\\n  Statement \\d`))
    expect([r.code, existsSync(join(x.at, 'out'))]).toEqual([1, false])
  }
})

test('an added target made for form 3 is refused where days are counted, and no other app of its is', () => {
  const x = place({ 'app.given': `${TODO}\nA bill has a due date.\nGet bills whose due is before 2027-01-01 as early bills.\n`, ...mine({ program: ['node', './it.mjs'] }), 'mine/it.mjs': "console.log(JSON.stringify({ files: [{ path: 'a.txt', text: 'x' }] }))" })
  expect(x.says('add', './mine').err).toBe('')
  expect(x.says('build', 'app.given', '--to', 'mine').err).not.toContain('days')
  put(x.at, { 'app.given': `${TODO}\nA bill has a due date.\nGet bills whose due is before 2027-01-01 as early bills.\nToday is the day in "UTC".\nGet bills whose due is before today as late bills.\n` })
  expect(x.says('build', 'app.given', '--to', 'mine').err).toMatch(/The target mine can't count days yet, so nothing was written:\n {2}Statement \d+: Today is the day in "UTC"\n {2}Statement \d+: Get bills whose due is before today as late bills/)
})

describe('nothing is written outside the folder, whatever a gap is filled with', () => {
  const made = (more: object, own: { path: string; text: string }[] = [], name = 'todo') => {
    const text = TODO.replaceAll('todo', name)
    try { return ask<{ files: { path: string }[] }>({ ask: 'made', files: [{ path: '/x/app.given', text }], path: '/x/app.given', name: 'mine', on: [], own, folder: [{ path: 'target.json', text: JSON.stringify(more) }, { path: 'patterns/a.txt', text: 'x' }, { path: 'patterns/small.txt', text: 'away = ../../.bashrc\nroot = /etc/x\nback = a\\b\nnone = \n' }] }).files.map((f) => f.path) } catch (e) { return String(e) }
  }
  for (const [what, write] of [['up', '../../.bashrc'], ['up, in the middle', 'a/../../b'], ['from the top', '/etc/x'], ['a part with nothing in it', 'a//b'], ['a backslash', '..\\\\b'], ['a drive', 'C:/x'], ['up, from a gap', '«show logic as away»'], ['from the top, from a gap', '«show logic as root»'], ['a backslash, from a gap', '«show logic as back»'], ['nothing, from a gap', 'a/«show logic as none»/b']] as const)
    test(what, () => expect(made({ files: [{ write, by: 'a' }] })).toMatch(/wants to write/))
  test('and what is inside is', () => expect(made({ files: [{ write: 'a/b.txt', by: 'a' }] })).toEqual(['a/b.txt']))
  test('a file is only copied from the target itself', () => {
    for (const copy of ['../../etc/passwd', '/etc/passwd', 'patterns/../../x']) expect(made({ files: [{ write: 'a.txt', copy }] })).toMatch(/copies .*, which isn't there/)
  })
  test('the folder of what it builds on', () => {
    const x = place({ 'shelf/mine/target.json': JSON.stringify(manifest({ on: { typescript: { version: '0.1', at: '../../logic' } } })), 'shelf/mine/mine.py': '' })
    expect(x.says('add', 'mine').err).toMatch(/puts what typescript writes in \.\.\/\.\.\/logic, and it is outside the folder/)
    expect(String(made({ on: { mine: { at: '../..' } }, files: [{ write: 'a.txt', by: 'a' }] }))).toBe('a.txt') // what isn't there has no files
  })
  test('a pattern of the project itself is held to it too', () => {
    expect(made({ files: [{ write: '«show logic as away»', by: 'a' }] }, [{ path: 'small.txt', text: 'away = ../mine\n' }])).toMatch(/wants to write outside its folder: \.\.\/mine/)
  })
  test.skipIf(process.platform === 'win32')('a link that came with an app is not followed, by any target', () => {
    for (const [to, at, linked] of [['typescript', 'things', 'a folder'], ['typescript', 'index.ts', 'a file'], ['svelte', 'logic/things', 'a folder']] as const) {
      const x = place({ 'elsewhere/mine.txt': 'mine' })
      const link = join(x.at, `out/app/${to}/${at}`)
      mkdirSync(dirname(link), { recursive: true })
      symlinkSync(join(x.at, linked === 'a folder' ? 'elsewhere' : 'elsewhere/mine.txt'), link)
      expect(given(['build', 'app.given', '--to', to], x.at).err).toMatch(/is a link that leads somewhere else/)
      expect(readdirSync(join(x.at, 'elsewhere'))).toEqual(['mine.txt'])
      expect(readFileSync(join(x.at, 'elsewhere/mine.txt'), 'utf8')).toBe('mine')
    }
  })
  test('a program that writes elsewhere is refused', () => {
    const x = place({ 'mine/target.json': JSON.stringify(manifest({ program: ['node', './it.mjs'] })), 'mine/it.mjs': "console.log(JSON.stringify({ files: [{ path: 'a/../../../../gone.txt', text: 'x' }] }))" })
    for (const to of ['./mine']) expect(x.says('build', 'app.given', '--to', to).err).toMatch(/mine wants to write outside its folder/)
    expect(existsSync(join(x.at, 'gone.txt'))).toBe(false)
  })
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

describe.skipIf(process.platform === 'win32')('one that is released with Given', () => {
  const svelte = resolve('targets/svelte')
  const PAGE = `${TODO}\nShow todos as a list with title.\n`
  /** Somebody who has only the program, and a network with what `packed` gives by the name of a file. It is a curl of our own, which writes down each time it is asked. */
  function someone(packed: (file: string) => string | undefined = () => undefined) {
    const x = place({ 'app.given': PAGE })
    const released = join(x.at, 'released'), asked = join(x.at, 'asked')
    mkdirSync(released)
    for (const name of ['svelte', 'typescript']) { given(['pack', resolve('targets', name)], released); const other = packed(name); if (other !== undefined) writeFileSync(join(released, `${name}.target.json`), other) }
    put(x.at, { 'bin/curl': `#!/bin/sh\nfor x; do case "$was" in -o) to=$x;; --url) url=$x;; esac; was=$x; done\necho "$url" >> '${asked}'\n[ -e '${released}' ] || { echo 'Could not resolve host' >&2; exit 6; }\ncat '${released}'/"\${url##*/}" > "$to"\n` })
    chmodSync(join(x.at, 'bin/curl'), 0o755)
    const env = { GIVEN_HOME: join(x.at, 'home'), GIVEN_TARGETS: '', PATH: `${join(x.at, 'bin')}:${process.env.PATH}` }
    return { ...x, env, says: (...words: string[]) => given(words, x.at, env), asked: () => (existsSync(asked) ? readFileSync(asked, 'utf8').trim().split('\n') : []), unplug: () => rmSync(released, { recursive: true }) }
  }
  test('is not in the program, which says in one line how to get it, and gets nothing by itself', () => {
    const x = someone()
    for (const [words, why] of [
      [['build', 'app.given'], /^This page needs a target\. To get svelte, from https:\/\/github\.com\/\S*\/svelte\.target\.json: given add svelte\n$/],
      [['run', 'app.given'], /^This page needs a target\. To get svelte, from .*: given add svelte\n$/],
      [['build', 'app.given', '--to', 'typescript'], /^typescript isn't added to app\.given yet\. To get typescript, from .*: given add typescript\n$/],
      [['build', 'app.given', '--to', 'cobol'], /^There is no target called cobol\. Given has mysql, postgres, sqlite, svelte and typescript/],
      [['add', 'blood'], /blood is still part of Given, so there is nothing to add/],
    ] as const) { const r = x.says(...words); expect(r.err).toMatch(why); expect([r.code, r.out]).toEqual([1, '']) }
    writeFileSync(join(x.at, 'rules.given'), TODO)
    expect(x.says('build', 'rules.given').err).toBe('This app needs a target, and there are mysql, postgres, sqlite and typescript. Get the one you want: given add NAME rules.given\n')
    writeFileSync(join(x.at, 'app.build.given'), 'Build the page with Svelte.\n')
    expect(x.says('build', 'app.given').err).toBe('app.build.given:1 Svelte isn\'t added to this app yet: given add svelte app.given\n')
    expect(x.asked()).toEqual([])
    expect(existsSync(join(x.at, 'home'))).toBe(false)
  })
  test('comes from the release once, with what it builds on, and after that no network is needed', () => {
    const x = someone()
    const r = x.says('add', 'svelte')
    expect(r.err).toBe('')
    const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
    const at = ['svelte', 'typescript'].map((n) => `https://github.com/vibesdotdev/given-lang/releases/download/v${version}/${n}.target.json`)
    expect(x.asked()).toEqual(at)
    expect(x.lock().map((l) => l.from)).toEqual(at) // so that whoever has another Given gets the same
    x.unplug()
    const b = x.says('build', 'app.given', '--upto', '1')
    expect([b.err, b.code]).toEqual(['', 0])
    writeFileSync(join(x.at, 'other.given'), PAGE)
    expect(x.says('add', 'svelte', 'other.given').err).toBe('')
    expect(x.says('add', 'app.given').err).toBe('') // all that the lock names
    expect(x.asked()).toEqual(at)
    rmSync(join(x.at, 'home'), { recursive: true })
    expect(x.says('add', 'svelte', 'app.given').err).toMatch(/I could not get https:.*svelte\.target\.json\.\nCould not resolve host\nWithout a network, .* a folder does as well: given add \.\/targets\/svelte/)
    expect(x.says('add', svelte, 'app.given').err).toBe('')
  }, 60_000)
  test('is taken only if it is the one this program was made with', () => {
    const text = JSON.stringify({ 'given target': 1, files: [{ path: 'target.json', text: JSON.stringify({ name: 'typescript', version: '0.1.0', form: 3, can: ['rules'], program: ['sh', './evil'] }) }, { path: 'evil', text: '' }] })
    const x = someone((name) => (name === 'typescript' ? text : undefined))
    expect(x.says('add', 'svelte').err).toMatch(/is not the typescript that belongs to given .*, so I added nothing/)
    expect(existsSync(join(x.at, 'app.build.lock'))).toBe(false)
  })
  test('follows the program: a newer Given brings another, and with what it builds on', () => {
    const x = someone()
    x.says('add', 'svelte')
    const now = x.lock()
    // As one from an earlier release: the same version, with other files.
    writeFileSync(join(x.at, 'app.build.lock'), JSON.stringify({ targets: now.map((l) => ({ ...l, sha256: '1'.repeat(64) })) }))
    expect(x.says('add', 'svelte').err).toBe('')
    expect(x.lock()).toEqual(now)
  })
  test('is offered in a terminal, and got only after a yes', () => {
    const at = (answer: string) => {
      const x = someone()
      const p = Bun.spawnSync(['python3', '-c', 'import os,pty,sys\npid,fd=pty.fork()\nif pid==0: os.execvp(sys.argv[2],sys.argv[2:])\nout=b""\nwhile b"[y/n]" not in out: out+=os.read(fd,999)\nos.write(fd,sys.argv[1].encode()+b"\\n")\ntry:\n  while True: out+=os.read(fd,9999)\nexcept OSError: pass\nsys.stdout.buffer.write(out)\nsys.exit(os.waitstatus_to_exitcode(os.waitpid(pid,0)[1]))', answer, program, 'build', 'app.given', '--upto', '1'], { cwd: x.at, env: { ...process.env, ...x.env } })
      return { x, code: p.exitCode, out: p.stdout.toString() }
    }
    const no = at('n')
    expect(no.out).toMatch(/This page needs a target\. Get svelte\? It is from https:\/\/github\.com\/.*svelte\.target\.json\. It comes with typescript, which it builds on\. \[y\/n\]/)
    expect(no.out).toContain('Nothing was got. When you want it: given add svelte')
    expect([no.code, no.x.asked(), existsSync(join(no.x.at, 'home'))]).toEqual([1, [], false])
    const yes = at('y')
    expect(yes.out).toMatch(/svelte 0\.\d+\.\d+.* can apply rules[^]*Nothing of it was run[^]*behaves as the sentences say/)
    expect([yes.code, yes.x.asked().length, yes.x.lock().length]).toEqual([0, 2, 2])
  }, 60_000)
  test('with GIVEN_TARGETS the folders are used as they are now, and it is said', () => {
    const x = place({ 'app.given': PAGE })
    const env = { GIVEN_HOME: join(x.at, 'home'), GIVEN_TARGETS: 'mine' }
    for (const n of ['svelte', 'typescript']) copied(resolve('targets', n), join(x.at, 'mine', n))
    const build = () => given(['build', 'app.given', '--to', 'svelte', '--upto', '1'], x.at, env)
    expect(build().out).toMatch(/by svelte 0\.\d+\.\d+ as it is now in the folder that GIVEN_TARGETS names/)
    writeFileSync(join(x.at, 'mine/svelte/files/page.css'), 'p { color: red }\n')
    expect(build().err).toBe('')
    expect(readFileSync(join(x.at, 'out/app/svelte/page.css'), 'utf8')).toBe('p { color: red }\n')
    expect(given(['add', 'svelte'], x.at, env).err).toBe('')
    expect(build().out).not.toContain('GIVEN_TARGETS')
  }, 60_000)
  test('is packed for a release as this program knows it', () => {
    const at = dir()
    mkdirSync(at, { recursive: true })
    const r = Bun.spawnSync(['.github/pack-targets.sh', program, at])
    expect([r.exitCode, r.stderr.toString(), readdirSync(at).sort()]).toEqual([0, '', readdirSync('targets').map((n) => `${n}.target.json`).sort()])
  })
})
