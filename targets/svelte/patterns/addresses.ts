// Where each page is, as the sentences say.
import type { Page } from './pages'

«each p in page.pages»
«if safe camel p.called is camel p.called»export «end»const «safe camel p.called»: Page = { at: «quoted p.at»«if p.by», by: «quoted camel p.by»«end» }
«if not safe camel p.called is camel p.called»
export { «safe camel p.called» as «camel p.called» }
«end»
«end»
export const PAGES = [«each p in page.pages»«safe camel p.called»«between», «end»]
