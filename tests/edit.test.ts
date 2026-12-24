// A form to change something: what the sentence means, what is refused, and what a person can do with it in a real browser.
// design/pages/README.md says what each part of it promises.
import { afterAll, describe, expect, test } from 'bun:test'
import { compile } from 'svelte/compiler'
import { ask, build, now, read, ReadError, says, units, write } from './given'
import { dir, lock } from './helpers'
import { pageOf } from './page'
import { browser, type Tab } from './tab'

const ISSUES = `A person has a name.
An issue has a title, a due date, an hours number, a status of open or closed and an urgent flag.
An issue belongs to a person as owner.
Only add an issue when its owner is in people.
Whenever a person is removed, remove issues with owner equals that person.
Get issues with status equals open as open issues.
Refuse anything that leaves issues with title equals "nothing" and urgent equals true.
Show issues as a list with title, due, hours and owner.
`
const FORM = 'Show a form to change an issue with title, due, hours, status, urgent and owner.'
const refused = (text: string) => { try { read(text) } catch (e) { const { message, hint } = e as ReadError; return `${message}. ${hint}` } throw new Error(`${text} was read`) }
const loose = (text: string, more: string) => { const r = ask<{ statements: { n: number; says: string[] }[]; trouble?: { message: string } }>({ ask: 'read', path: '/x/a.given', files: [{ path: '/x/a.given', text: `${text}${more}` }] }); return r.trouble?.message ?? r.statements.at(-1)!.says.join(' ') }

describe('the sentence', () => {
  test('is said back the same, and published', () => {
    const s = read(`${ISSUES}${FORM}`)
    expect(says(s).at(-1)).toBe(FORM)
    expect(s.statements.at(-1)!.meanings).toEqual([{ kind: 'change', set: 'issues', fields: ['title', 'due', 'hours', 'status', 'urgent', 'owner'] }])
    expect(now(s)).toContain(FORM)
    const open = read(`${ISSUES}Show a form to change an open issue with title.`)
    expect(says(open).at(-1)).toBe('Show a form to change an open issue with title.')
    expect(open.statements.at(-1)!.meanings).toEqual([{ kind: 'change', set: 'open issues', fields: ['title'] }])
  })
  test('lets what something belongs to change, only when it is in the form', () => {
    const settled = (text: string) => read(`${ISSUES}${text}`).program.guards.some((g: { field?: string; says: string }) => g.field === 'owner')
    expect(settled('')).toBe(true)
    expect(settled('Show a form to change an issue with title.')).toBe(true)
    expect(settled(FORM)).toBe(false)
    expect(settled(`${FORM}\nInstead of statement 9, show a form to change an issue with title.`)).toBe(true)
  })
  for (const [said, is] of [
    ['There should be a form to edit an issue with its title and due date.', 'Show a form to change an issue with title and due.'],
    ['Add a form to update an open issue\'s title.', 'Show a form to change an open issue with title.'],
    ['People should be able to edit an issue.', 'Show a form to change an issue with title, due, hours, status and urgent.'],
    ['Let people change an issue with title, due and hours.', 'Show a form to change an issue with title, due and hours.'],
  ] as const) test(`is read from "${said}"`, () => expect(loose(ISSUES, said)).toBe(is))
  test('is refused where it could not be used', () => {
    expect(refused(`${ISSUES}Show a form to change an issue.`)).toMatch(/what can be changed.*with title, due, hours, status, urgent and owner/)
    expect(refused(`${ISSUES}Show a form to change an issue with title and title.`)).toMatch(/title is in this form twice/)
    expect(refused(`${ISSUES}Show a form to change an issue with id.`)).toMatch(/an id never changes/)
    expect(refused(`${ISSUES}Show a form to change a person with name.`)).toMatch(/no list of people, so there is nowhere to change one.*Show people as a list/)
    expect(refused('A user has a name.\nA charge belongs to a user and has an amount number.\nEach charge is answered by @bank.charge with paid or declined.\nShow charges as a list.\nShow a form to change a charge with amount.')).toMatch(/only @bank.charge can say/)
  })
})

describe('in Svelte', () => {
  test('compiles without a warning, and the logic does what the sentences say', () => {
    const two = `${ISSUES}${FORM}\nShow a form to change an open issue with title.`
    const files = units(read(two), 'svelte')
    for (const u of files.filter((u) => u.path.endsWith('.svelte'))) for (const generate of ['client', 'server'] as const) expect([u.path, compile(u.text, { filename: u.path, generate }).warnings]).toEqual([u.path, []])
    expect(files.map((u) => u.path).filter((x) => /^(Change|edit)/.test(x)).sort()).toEqual(['ChangeIssue.svelte', 'ChangeIssue2.svelte', 'edit.css', 'edit.ts'])
    const b = build(read(`${ISSUES}${FORM}`), 'svelte', dir(), lock(), 1)
    expect(b.wrong ?? b.untried).toBeUndefined()
  }, 60_000)
  test('brings nothing to a page without one', () => {
    expect(units(read(ISSUES), 'svelte').some((u) => /edit|dialog/i.test(`${u.path}${u.path.endsWith('.svelte') ? u.text : ''}`))).toBe(false)
  })
})

const open = await browser()
afterAll(async () => void (await open?.close()), 60_000)
/** The page in a browser, with two people and two issues. */
async function opened(more: string, use: (tab: Tab) => Promise<void>) {
  const at = dir()
  write(read(`${ISSUES}${more}`), 'svelte', at)
  await Bun.write(`${at}/page.html`, await pageOf(at))
  const tab = await open!.newPage({ viewport: { width: 360, height: 640 } })
  const wrong: string[] = []
  tab.on('pageerror', (e) => wrong.push(e.message))
  try {
    await tab.goto(`file://${at}/page.html`)
    await tab.evaluate(() => {
      const { people, issues } = (window as any).logic
      people.add({ name: 'Ana' }, { name: 'Bo' })
      issues.add({ title: 'Broken link', due: '2026-05-01', hours: 2, owner: 1 }, { title: 'Slow page', due: '2026-06-01', hours: 5, owner: 2 })
    })
    await use(tab)
    expect(wrong).toEqual([])
  } finally { await tab.close() }
}
const issue = (tab: Tab, id = 1) => tab.evaluate((id: number) => (window as any).logic.issues.get(id), id)
const meanwhile = (tab: Tab, id: number, values: object) => tab.evaluate(({ id, values }: { id: number; values: object }) => (window as any).logic.issues.set((x: any) => x.id === id, values), { id, values })
const button = (tab: Tab, nth = 0) => tab.getByRole('button', { name: 'Change', exact: true }).nth(nth)
const form = (tab: Tab) => tab.getByRole('dialog')
const box = (tab: Tab, name: string) => form(tab).locator('label').filter({ hasText: new RegExp(`^\\s*${name}`) }).locator('input, select')
const save = (tab: Tab) => form(tab).getByRole('button', { name: 'Save' }).click()

describe.skipIf(!open)('in a browser', () => {
  test('starts closed, opens with what is so, and the keyboard goes in and comes back', () => opened(FORM, async (tab) => {
    expect(await form(tab).count()).toBe(0)
    await button(tab).focus()
    await tab.keyboard.press('Enter')
    expect(await tab.getByRole('dialog', { name: 'Change Broken link' }).count()).toBe(1)
    expect(await Promise.all(['Title', 'Due', 'Hours', 'Status', 'Owner'].map((x) => box(tab, x).inputValue()))).toEqual(['Broken link', '2026-05-01', '2', 'open', '1'])
    expect(await box(tab, 'Urgent').isChecked()).toBe(false)
    expect(await box(tab, 'Title').evaluate((e) => e === document.activeElement)).toBe(true)
    await tab.keyboard.press('Escape')
    expect(await form(tab).count()).toBe(0)
    expect(await button(tab).evaluate((e) => e === document.activeElement)).toBe(true)
  }), 30_000)
  test('saves everything that was typed as one change', () => opened(`${FORM}\nOnly change title of an issue when its urgent equals false.`, async (tab) => {
    // Each by itself: once it is urgent, the title could not be changed any more.
    await button(tab).click()
    await box(tab, 'Urgent').check()
    await box(tab, 'Title').fill('Dead link')
    await box(tab, 'Hours').fill('-3')
    await box(tab, 'Status').selectOption('closed')
    await box(tab, 'Owner').selectOption({ label: 'Bo' })
    expect(await issue(tab)).toMatchObject({ title: 'Broken link', urgent: false, owner: 1 }) // nothing before Save
    await save(tab)
    expect(await issue(tab)).toEqual({ id: 1, title: 'Dead link', due: '2026-05-01', hours: -3, status: 'closed', urgent: true, owner: 2 })
    expect(await form(tab).count()).toBe(0)
    expect(await issue(tab, 2)).toMatchObject({ title: 'Slow page', hours: 5 })
  }), 30_000)
  test('says of what someone may not see that it is not shown, and leaves it alone', () => opened(`${FORM}
Given the signed-in person as me.
Only show hours of an issue when its owner is me.
Only show status of an issue when its owner is me.
Only show urgent of an issue when its owner is me.
Only show due of an issue when its owner is me.`, async (tab) => {
    await button(tab).click()
    const seen = () => Promise.all(['Title', 'Due', 'Hours'].map((x) => box(tab, x).inputValue()))
    expect(await seen()).toEqual(['Broken link', '', ''])
    expect(await box(tab, 'Hours').evaluate((e: any) => e.placeholder)).toBe('Not shown')
    expect(await box(tab, 'Status').evaluate((e: any) => e.selectedOptions[0].label)).toBe('Not shown')
    expect(await box(tab, 'Urgent').evaluate((e: any) => e.indeterminate)).toBe(true)
    await box(tab, 'Urgent').check()
    expect(await box(tab, 'Urgent').evaluate((e: any) => e.indeterminate)).toBe(false)
    await box(tab, 'Hours').fill('7')
    await box(tab, 'Hours').fill('')
    await box(tab, 'Title').fill('Dead link')
    await save(tab)
    expect(await issue(tab)).toEqual({ id: 1, title: 'Dead link', due: '2026-05-01', hours: 2, status: 'open', urgent: true, owner: 1 }) // all but these two is as it was
    await tab.evaluate(() => (window as any).logic.me.signIn(1))
    await button(tab).click()
    expect(await seen()).toEqual(['Dead link', '2026-05-01', '2'])
    expect(await box(tab, 'Hours').evaluate((e: any) => e.placeholder)).toBe('')
  }), 30_000)
  test('changes only what was typed, and follows the rest', () => opened(FORM, async (tab) => {
    await button(tab).click()
    await box(tab, 'Due').fill('2026-05-08')
    await meanwhile(tab, 1, { title: 'Broken link on the first page', due: '2026-12-24' })
    expect(await box(tab, 'Title').inputValue()).toBe('Broken link on the first page')
    expect(await box(tab, 'Due').inputValue()).toBe('2026-05-08')
    await save(tab)
    expect(await issue(tab)).toMatchObject({ title: 'Broken link on the first page', due: '2026-05-08' })
  }), 30_000)
  test('says why it was refused, keeps what was typed, and changes none of it', () => opened(FORM, async (tab) => {
    await button(tab).click()
    await box(tab, 'Title').fill('nothing')
    await box(tab, 'Urgent').check()
    await box(tab, 'Hours').fill('9')
    await save(tab)
    expect(await form(tab).getByRole('alert').textContent()).toMatch(/title/)
    expect(await form(tab).getByRole('alert').isVisible()).toBe(true)
    expect(await issue(tab)).toMatchObject({ title: 'Broken link', urgent: false, hours: 2 })
    expect([await box(tab, 'Title').inputValue(), await box(tab, 'Hours').inputValue(), await box(tab, 'Urgent').isChecked()]).toEqual(['nothing', '9', true])
    await box(tab, 'Title').fill('something')
    await save(tab)
    expect(await issue(tab)).toMatchObject({ title: 'something', urgent: true, hours: 9 })
  }), 30_000)
  for (const [how, leave] of [['Cancel', (tab: Tab) => form(tab).getByRole('button', { name: 'Cancel' }).click()], ['Escape', (tab: Tab) => tab.keyboard.press('Escape')]] as const)
    test(`${how} lets go of what was typed, and of why it was refused`, () => opened(FORM, async (tab) => {
      await button(tab).click()
      await box(tab, 'Title').fill('nothing')
      await box(tab, 'Urgent').check()
      await save(tab)
      await leave(tab)
      expect(await form(tab).count()).toBe(0)
      expect(await issue(tab)).toMatchObject({ title: 'Broken link', urgent: false })
      // A browser says that it closed a moment after it did, and the reason goes with that.
      const said = async () => (await tab.locator('[role=alert]').allTextContents()).join('')
      for (let i = 0; i < 50 && await said(); i++) await Bun.sleep(20)
      expect(await said()).toBe('')
      await button(tab).click()
      expect([await box(tab, 'Title').inputValue(), await box(tab, 'Urgent').isChecked()]).toEqual(['Broken link', false])
    }), 30_000)
  test('a number can be typed one key at a time, and has to be one', () => opened(FORM, async (tab) => {
    await button(tab).click()
    await box(tab, 'Hours').fill('')
    await save(tab)
    expect(await form(tab).count()).toBe(1) // the browser says that it is needed
    await box(tab, 'Hours').pressSequentially('-12')
    await save(tab)
    expect((await issue(tab)).hours).toBe(-12)
  }), 30_000)
  test('closes with what it was about, and the keyboard goes on from there', () => opened(FORM, async (tab) => {
    await button(tab).click()
    await box(tab, 'Title').fill('Too late')
    await tab.evaluate(() => (window as any).logic.issues.remove((x: any) => x.id === 1))
    expect(await form(tab).count()).toBe(0)
    expect(await tab.evaluate(() => (window as any).logic.issues.rows.length)).toBe(1)
    expect(await tab.evaluate(() => document.activeElement?.closest('li')?.textContent)).toContain('Slow page')
    await button(tab).click() // nothing is left over it
    expect(await tab.getByRole('dialog', { name: 'Change Slow page' }).count()).toBe(1)
  }), 30_000)
  test('is only there for those it is for', () => opened('Show a form to change an open issue with title.', async (tab) => {
    expect(await button(tab, 1).count()).toBe(1)
    await meanwhile(tab, 1, { status: 'closed' })
    expect(await tab.getByRole('button', { name: 'Change', exact: true }).count()).toBe(1)
    await button(tab).click()
    expect(await tab.getByRole('dialog', { name: 'Change Slow page' }).count()).toBe(1)
  }), 30_000)
  test('nothing in it is cut off on a phone, and everything has a name', () => opened(FORM, async (tab) => {
    await meanwhile(tab, 1, { title: 'x'.repeat(80) })
    await button(tab).click()
    const seen = await form(tab).evaluate((d) => ({ sideways: d.scrollWidth - d.clientWidth, page: document.documentElement.scrollWidth - innerWidth, unnamed: [...d.querySelectorAll<HTMLInputElement>('input, select')].filter((x) => !x.labels?.[0]?.textContent?.trim()).length, wide: d.getBoundingClientRect().right <= innerWidth && d.getBoundingClientRect().left >= 0 }))
    expect(seen).toEqual({ sideways: 0, page: 0, unnamed: 0, wide: true })
  }), 30_000)
  test('the browser asks before the page is left with something not saved, and only then', () => opened(FORM, async (tab) => {
    let asked = 0
    tab.on('dialog', (d) => { asked++; void d.dismiss() })
    const leaves = async () => { const was = asked; await tab.goto('about:blank').catch(() => {}); return [asked - was, tab.url() === 'about:blank'] }
    await button(tab).click()
    await box(tab, 'Title').fill('Not yet')
    expect(await leaves()).toEqual([1, false])
    expect(await box(tab, 'Title').inputValue()).toBe('Not yet')
    await save(tab)
    await button(tab).click()
    expect(await leaves()).toEqual([0, true])
  }), 30_000)
})
