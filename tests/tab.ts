// A real browser, for tests that do what a person does on a page. Where there is no Playwright they are skipped, and the test run says so.
import { existsSync } from 'node:fs'
import { basename, delimiter, join } from 'node:path'

// What the tests use of Playwright, which is not among the packages here.
export type Place = {
  getByRole(role: string, how?: { name?: string | RegExp; exact?: boolean }): Place
  locator(what: string): Place
  filter(how: { hasText: string | RegExp }): Place
  nth(n: number): Place
  count(): Promise<number>
  click(): Promise<void>
  focus(): Promise<void>
  check(): Promise<void>
  fill(text: string): Promise<void>
  pressSequentially(text: string): Promise<void>
  selectOption(which: string | { label: string }): Promise<unknown>
  inputValue(): Promise<string>
  isChecked(): Promise<boolean>
  isVisible(): Promise<boolean>
  textContent(): Promise<string | null>
  allTextContents(): Promise<string[]>
  evaluate<R>(run: (e: HTMLElement) => R): Promise<R>
}
export type Tab = Pick<Place, 'getByRole' | 'locator'> & {
  evaluate<R>(run: () => R): Promise<R>
  evaluate<R, X>(run: (x: X) => R, x: X): Promise<R>
  keyboard: { press(key: string): Promise<void> }
  on(what: 'pageerror', run: (e: Error) => void): unknown
  on(what: 'dialog', run: (d: { dismiss(): Promise<void> }) => void): unknown
  route(url: string, run: (r: { fulfill(with_: object): Promise<void> }) => Promise<void>): Promise<unknown>
  goto(url: string): Promise<unknown>
  goBack(): Promise<unknown>
  goForward(): Promise<unknown>
  reload(): Promise<unknown>
  title(): Promise<string>
  url(): string
  close(): Promise<void>
}
/** Tabs that are opened in one `newContext` have the same cookies, as in one browser. */
type Browser = { newPage(o: object): Promise<Tab>; newContext(): Promise<{ newPage(): Promise<Tab>; close(): Promise<void> }>; close(): Promise<void> }
/** Bun's tests don't look where NODE_PATH says, so it is asked for by its place. */
export async function browser(): Promise<Browser | undefined> {
  const places = [process.cwd(), ...(process.env.NODE_PATH ?? '').split(delimiter).filter((p) => p).map((p) => join(p, 'playwright'))]
  const path = places.flatMap((p) => { try { return [Bun.resolveSync('playwright', p)] } catch { return existsSync(join(p, 'package.json')) && basename(p) === 'playwright' ? [join(p, 'index.js')] : [] } })[0]
  const at = path && (await import(path).catch(() => undefined))
  const open = await (at?.chromium ?? at?.default.chromium)?.launch().catch(() => undefined)
  if (!open && process.env.CI) throw new Error('This needs Playwright and a browser') // there it has to be, or nobody would notice
  if (!open) console.warn('Nothing here is tried in a browser. That needs Playwright: npm install playwright && npx playwright install chromium')
  return open
}
