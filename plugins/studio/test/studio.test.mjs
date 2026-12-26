// The studio as somebody uses it, in a real browser, with test/given.mjs in the place of given.
//   PICTURES=folder    keeps pictures of how it looked
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { folder, playwright, studio } from './help.mjs'

let browser
before(async () => { browser = await playwright().chromium.launch() })
after(() => browser.close())

const PICTURES = process.env.PICTURES
const picture = async (page, name) => { if (PICTURES) { await page.waitForTimeout(350); await page.screenshot({ path: `${PICTURES}/${name}.png` }) } }

/** A studio with its page open, and everything gone afterwards. */
async function open(t, { noPage = false, look = {}, words = [] } = {}) {
  const f = await folder(noPage)
  const s = await studio(f.at, ['--browser', ...words])
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, ...look })
  t.after(async () => { await context.close(); await s.stop(); f.gone() })
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  t.after(() => assert.deepEqual(errors, []))
  await page.goto(s.address)
  const app = page.frameLocator('iframe')
  if (!noPage) await app.getByRole('heading', { name: 'Dinner' }).waitFor()
  const press = async (name) => { const b = page.getByRole('button', { name, exact: true }); await b.and(page.locator(':not([aria-disabled=true])')).waitFor(); await b.click() }
  const comment = async (words) => { await page.getByLabel('What should be different?').fill(words); await page.locator('.write button.wide').last().click() }
  return { f, s, context, page, app, press, comment, sees: (text) => page.getByText(text).first().waitFor() }
}
const api = (s, what, o, headers = {}) => new Promise((ok, no) => {
  const u = new URL(s.origin)
  const q = http.request({ host: u.hostname, port: u.port, path: `/api/${what}`, method: o ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...headers } }, (r) => { r.resume(); ok(r.statusCode) })
  q.on('error', no); q.end(o && JSON.stringify(o))
})

test('from a click to the app that was built again', async (t) => {
  const { f, s, page, app, press, comment, sees } = await open(t)
  assert.equal(page.url(), `${s.origin}/`, 'the secret is out of the address')
  await picture(page, '1-open')
  await press('Point at something in the app')
  await app.getByText('Add me').hover()
  await picture(page, '2-pointing')
  await app.getByText('Add me').click()
  assert.equal(await app.locator('#clicks').textContent(), 'Not clicked', 'the app does not notice')
  await sees('button “Add me”')
  await page.keyboard.type('It should say “Count me in”')
  await picture(page, '3-pointed')
  await page.keyboard.press('Control+Enter')
  await sees('Is this what you mean?')
  assert.match(f.read('main.given'), /Add me/, 'nothing is written before the yes')
  await picture(page, '4-change')
  await press('Yes, build it')
  await sees('Building')
  await picture(page, '5-building')
  await app.getByRole('button', { name: 'Count me in' }).waitFor()
  await sees('All 16 checks are right.')
  await page.getByText('What Given said about it').click()
  await sees('It looks calm.')
  await picture(page, '6-done')
  const [, change, again] = f.asked()
  assert.deepEqual([change[0], change[2], again], ['change', '--pointing-at', ['run', '--json']])
  assert.match(change[3], /^The button “Add me”, in the form\. It was in the middle of the screen\./)
  assert.doesNotMatch(change[3], /typed by somebody/, 'what somebody typed stays in the app')
  assert.match(change[3], /on the page “Dinner”, at the address \/$/)
  // The app itself works as it always did.
  await app.getByRole('button', { name: 'Count me in' }).click()
  await app.getByText('Clicked', { exact: true }).waitFor()
})

test('a change that is refused, with only the keyboard, and in a window of the app', async (t) => {
  const { f, page, app, sees } = await open(t)
  await page.locator('iframe').evaluate((el) => { el.src += '?modal' })
  await app.getByText('The table is full.').waitFor()
  await page.getByRole('button', { name: 'Point at something in the app' }).press('Enter')
  await app.locator('html[style*=crosshair]').waitFor()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await sees('text “The table is full.”')
  await page.getByRole('button', { name: 'window “Sorry”' }).press('Enter')
  await sees('window “Sorry”')
  await page.getByLabel('What should be different?').focus()
  await page.keyboard.type('Say it nicer')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  const no = page.getByRole('button', { name: 'No, I’ll say it differently' })
  await no.press('Enter')
  assert.ok(await no.isVisible(), 'a key that was meant for something else is no answer')
  await page.waitForTimeout(700)
  await no.press('Enter')
  await sees('You said no, so nothing was changed.')
  assert.equal(await page.getByLabel('What should be different?').inputValue(), 'Say it nicer', 'the words are back, to say it differently')
  assert.match(f.read('main.given'), /Add me/)
  assert.match(f.asked().at(-1)[3], /^The window “Sorry”\. That is/)
})

test('a question that only the person can answer, and commands', async (t) => {
  const { f, page, press, comment, sees } = await open(t)
  await comment('This is unclear, with commands')
  await sees('Which colour should the button have?')
  await picture(page, '7-asks')
  await page.getByLabel('Which colour should the button have?').fill('Green')
  await press('Answer')
  await press('Yes, build it')
  await sees('May this run on your computer?')
  await sees('node server.js')
  await picture(page, '8-commands')
  await press('Yes')
  await sees('It is in the app.')
  assert.match(f.asked().at(-2).at(-1), /^This is unclear, with commands\n"Which colour should the button have\?" The answer is: Green$/)
  // A no while it is building is about something else than the comment, which is in the files by then.
  await comment('Something vague')
  await press('Yes, build it')
  await sees('May your files say it like this?')
  await press('No')
  await sees('You can say it your own way in the files')
  await sees('Your files have the change')
  await press('Leave it')
  await comment('--yes')
  await sees('Is this what you mean?') // and it isn't Given's own --yes
})

test('questions before a build, answered in words', async (t) => {
  const { f, page, press, comment, sees } = await open(t)
  await comment('It asks')
  await press('Yes, build it')
  await sees('Who can see the list?')
  await page.waitForTimeout(700)
  await picture(page, '9-answer')
  await press('only people on it')
  await sees('How many can be on it?')
  await page.waitForTimeout(700)
  await page.getByLabel('How many can be on it?').fill('Seven,\nor eight')
  await press('Answer')
  await sees('It is in the app.')
  assert.equal(f.read('answers.log'), 'only people on it\nSeven, or eight\n')
})

test('checks that fail, and given that dies', async (t) => {
  const { f, page, press, comment, sees } = await open(t)
  await comment('Something wrong comes of this')
  await press('Yes, build it')
  await sees('One thing isn’t right yet')
  await sees('It was added a second time.')
  await page.getByAltText('How it looked then').waitFor()
  await picture(page, '9-wrong')
  await press('Try again')
  await sees('It is in the app.')
  assert.deepEqual(f.asked().slice(-2), [['build', '--json'], ['run', '--json']], 'the change isn’t asked again')

  await comment('Now it dies')
  await press('Yes, build it')
  await sees('Given ended in the middle of it')
  await sees('Killed')
  await comment('And this comes after it')
  await page.getByText('Next', { exact: true }).waitFor()
  await picture(page, '10-gone')
  await press('Go on with the next')
  await sees('Is this what you mean?')
})

test('two tabs, comments that wait, and stopping', async (t) => {
  const { f, s, context, page, press, comment, sees } = await open(t)
  const other = await context.newPage()
  await other.goto(s.address)
  await comment('Build this slowly')
  await sees('Is this what you mean?')
  await other.getByRole('button', { name: 'Yes, build it' }).click()
  await sees('Building')
  await comment('And then this')
  await comment('Not this one')
  await other.getByText('And then this').waitFor()
  await picture(page, '11-waiting')
  await other.getByRole('button', { name: 'Take away: Not this one' }).click()
  await page.getByText('Not this one').waitFor({ state: 'detached' })
  assert.equal(await api(s, 'answer', { id: 1, yes: true }, { authorization: `Bearer ${s.secret}` }), 409, 'a question is answered once')
  await press('Stop')
  await sees('You stopped it')
  f.write('go', '')
  await press('Try again')
  await sees('And then this')
  await sees('Is this what you mean?')
  await page.reload()
  await sees('Is this what you mean?') // the secret stays with the tab
  await other.close()
})

test('what you wrote is still there when the studio is opened again', async (t) => {
  const { f, s, page, comment, sees } = await open(t)
  await comment('Make it green')
  await sees('Is this what you mean?')
  await comment('And then this')
  await page.getByText('Next', { exact: true }).waitFor()
  await s.stop()
  assert.match(f.read('main.given'), /Add me/)
  const again = await studio(f.at, ['--browser'])
  t.after(() => again.stop())
  await page.goto(again.address)
  await sees('Is this what you mean?')
  await sees('Make it green')
  await sees('And then this')
  await page.waitForTimeout(700)
  await page.getByRole('button', { name: 'No, I’ll say it differently' }).click()
  await page.getByText('Next', { exact: true }).waitFor({ state: 'detached' })
  await sees('And then this')
  await sees('Is this what you mean?')
})

test('a hostile page gets nowhere', async (t) => {
  const { f, s, context, page, app, sees } = await open(t)
  const { appOrigin } = await page.locator('iframe').evaluate((el) => ({ appOrigin: new URL(el.src).origin }))
  assert.notEqual(appOrigin, s.origin)
  const bearer = { authorization: `Bearer ${s.secret}` }
  assert.equal(await api(s, 'comment', { words: 'x' }), 401)
  assert.equal(await api(s, 'comment', { words: 'x' }, { authorization: 'Bearer nearly' }), 401)
  assert.equal(await api(s, 'comment', { words: 'x' }, { ...bearer, origin: appOrigin }), 403, 'also with the secret, not from the app')
  assert.equal(await api(s, 'events', null, { ...bearer, origin: 'http://evil.example' }), 403)
  assert.equal(await api(s, 'events', null, { ...bearer, host: `evil.example:${new URL(s.origin).port}` }), 421, 'another name for this computer')
  assert.equal(await api({ origin: appOrigin }, '', null, { host: 'evil.example' }), 421)

  // From inside the app, and from a page elsewhere: with everything that a page can try.
  await page.locator('iframe').evaluate((el) => { el.src = `${new URL(el.src).origin}/plain` })
  await app.getByText('Hello').waitFor()
  const inside = page.frames().find((x) => x.url().endsWith('/plain'))
  const tries = async (studio) => {
    const out = {}
    const attempt = async (name, how) => { try { out[name] = await how() } catch { out[name] = 'no' } }
    await attempt('read', async () => (await fetch(`${studio}/api/events`)).status)
    await attempt('page', async () => (await fetch(`${studio}/`)).text())
    await attempt('write', async () => (await fetch(`${studio}/api/comment`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"words":"x"}' })).status)
    await fetch(`${studio}/api/comment`, { method: 'POST', mode: 'no-cors', body: '{"words":"x"}' }).catch(() => {})
    await attempt('parent', () => window.parent !== window && window.parent.location.href)
    await attempt('storage', () => window.parent !== window && window.parent.sessionStorage.secret)
    out.referrer = document.referrer
    window.parent.postMessage({ given: 'pointed', things: [{ what: 'button', text: 'nobody clicked this' }] }, '*')
    if (window.top !== window) try { window.top.location = 'http://127.0.0.1:1/' } catch { /* refused, as it should be */ }
    return out
  }
  assert.deepEqual(await inside.evaluate(tries, s.origin), { read: 'no', page: 'no', write: 'no', parent: 'no', storage: 'no', referrer: '' })
  await page.waitForTimeout(200)
  assert.equal(await page.getByText('nobody clicked this').count(), 0)
  assert.equal(page.url(), `${s.origin}/`)

  const evil = http.createServer((q, a) => a.setHeader('content-type', 'text/html').end(q.url === '/frame' ? `<iframe src="${s.origin}/"></iframe><iframe src="${appOrigin}/plain"></iframe>` : '<p>Win a prize</p>')).listen(0, '127.0.0.1')
  await new Promise((r) => evil.on('listening', r))
  t.after(() => evil.close())
  const elsewhere = await context.newPage()
  await elsewhere.goto(`http://127.0.0.1:${evil.address().port}/`)
  const got = await elsewhere.evaluate(tries, s.origin)
  assert.deepEqual([got.read, got.page, got.write], ['no', 'no', 'no'])
  const frames = await context.newPage()
  await frames.goto(`http://127.0.0.1:${evil.address().port}/frame`)
  for (const x of frames.frames().slice(1)) assert.match(x.url(), /^chrome-error:/, 'nobody else can show it in a frame')
  await frames.goto(`${s.origin}/`)
  await frames.getByText('Which app?').waitFor() // no secret, no studio
  assert.deepEqual(f.asked(), [['run', '--json']], 'and Given was asked nothing')
  await sees('What should be different?')
})

test('what an app needs goes through', async (t) => {
  const { f, page, context } = await open(t)
  const inside = page.frames()[1]
  const at = new URL(inside.url()).origin
  const get = (path) => inside.evaluate(async (p) => { const r = await fetch(p); return { url: r.url, text: await r.text(), encoding: r.headers.get('content-encoding') } }, path)
  await get('/enter')
  const me = await get('/old') // a redirect to the app's own full address
  assert.equal(me.url, `${at}/me`)
  assert.deepEqual(JSON.parse(me.text), { cookie: 'who=Ana; two=2', host: new URL(f.own).host, origin: '', referer: `${f.own}/` })
  assert.deepEqual(await get('/data'), { url: `${at}/data`, text: '{"some":"data"}', encoding: 'gzip' })
  assert.equal(await inside.evaluate(() => new Promise((r) => { const w = new WebSocket(`ws://${location.host}/ws`); w.onmessage = (e) => { r(e.data); w.close() }; w.onopen = () => w.send('Hi'); w.onerror = () => r('no') })), `Hi from ${f.own}`)

  const p = await context.newPage()
  await p.goto(`${at}/plain`)
  assert.equal(await p.title(), 'ran', 'an inline script that was allowed still is')
  await p.goto(`${at}/slow`, { waitUntil: 'commit' })
  await p.getByText('First').waitFor({ timeout: 1000 })
  assert.equal(await p.getByText('Last').count(), 0, 'a page that comes in parts still does')
  // Loading again after a build begins at the page that somebody was on.
  assert.equal(await inside.evaluate(() => document.compatMode), 'CSS1Compat')
})

test('an app without a page', async (t) => {
  const { f, page, comment, sees } = await open(t, { noPage: true, look: { colorScheme: 'dark' } })
  await sees('This app has no page to show here')
  await page.getByLabel('What you saw').fill('$ split settle\nBen gives Ana 10.00')
  await picture(page, '12-no-page')
  await comment('Say how much it is in total')
  await sees('Is this what you mean?')
  assert.equal(f.asked().at(-1)[3], 'What was seen:\n$ split settle\nBen gives Ana 10.00')
  await page.setViewportSize({ width: 390, height: 780 })
  await picture(page, '13-small-dark')
})

test('dark, small, and a studio that is closed', async (t) => {
  const { s, page, app, comment, sees } = await open(t, { look: { colorScheme: 'dark' } })
  await comment('Other words')
  await sees('Is this what you mean?')
  await picture(page, '14-dark')
  await page.setViewportSize({ width: 420, height: 800 })
  await app.getByRole('heading', { name: 'Dinner' }).waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 420)
  await picture(page, '15-small')
  await s.stop()
  await sees('The studio doesn’t answer')
  assert.match(s.said(), /The app is still running/)
})
