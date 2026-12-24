// Sections of the page that are written in another language. Each gets its place here, all there is to see, and a way to ask for a change.
import { request, seen, type What } from './logic/given'
«if page.confirms»
import { asks } from './ask'
«end»
«each e in page.elsewhere»
import { section as «safe camel e.with» } from './sections/«e.with»/section.js'
«end»

const ALL = { «each e in page.elsewhere»'«e.with»': «safe camel e.with»«between», «end» }
export const elsewhere = (name: keyof typeof ALL, at: number) => (place: HTMLElement) => {
  const its = ALL[name](at, place, «if page.confirms»(what: What) => (what.do === 'press' ? asks(() => request(what)) : request(what))«else»request«end»)
  const stop = seen.subscribe(its.seen)
  return () => { stop(); its.end() }
}
