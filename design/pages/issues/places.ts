// Show a page called "People" at "/people". Each issue has a page at "/issues/" followed by its id.
import type { Page } from './pages'

export const FIRST: Page & { name?: string } = { at: '/' }
export const PEOPLE: Page & { name?: string } = { name: 'People', at: '/people' }
export const ISSUE: Page & { name?: string } = { at: '/issues', by: 'id' }
export const PAGES = [FIRST, PEOPLE, ISSUE]
