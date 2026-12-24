// Where each page is, as the sentences say.
import type { Page } from './pages'

«each p in page.pages»
export const «camel p.called»: Page = { at: «quoted p.at»«if p.by», by: «quoted camel p.by»«end» }
«end»
export const PAGES = [«each p in page.pages»«camel p.called»«between», «end»]
