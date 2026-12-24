import './find.css'
import { counted, heard, looking«if narrows», narrows«end» } from './find'

// What someone looks for here. Nothing that a sentence names is called "the …", so these names are free.
const theSearch = looking('«at»', {«each f in filters» «quoted f.name»: «show f as offered»«between»,«end»«if filters» «end»}, [«each s in sorts»«quoted s.at»«between», «end»], «if step»«step»«else»0«end»)
«if sent»
// The server finds them, and sends only what is on the screen.
const thePart = «bring "partOf" from "given"»(«quoted list.name», «show list as list»)
$effect.pre(() => thePart.look({ ...$theSearch«if of», of«end» }))
$effect.pre(() => () => thePart.leave())
const theFound = $derived($thePart.rows)
const theCount = $derived($thePart.asked ? counted($thePart.found, $thePart.asked, «quoted one», «quoted many») : '')
«else»
«each n in names»
const the«pascal n.name»Names = $derived(new Map($«show n as list».map((x) => [x.id, x.«camel n.shown»])))
«end»
const theFound = $derived.by(() => {
  «if search»
  const typed = «bring "words" from "match"»($theSearch.search)
  «end»
  «if filters»
  const { by } = $theSearch
  «end»
  «if sorts»
  const { sort } = $theSearch
  «end»
  return $«show list as list»«if of».filter((x) => x.«camel of.by» === of)«end»
    «if search»
    .filter((x) => «bring "has" from "match"»(typed«each f in search.fields», «show f as searched»«end»))
    «end»
    «if filters»
    .filter((x) => «each f in filters»«bring "is" from "match"»(by[«quoted f.name»], x.«camel f.name»)«between» && «end»)
    «end»
    «if sorts»
    .toSorted((a, b) =>
      «each s in sorts»
      sort === «quoted s.at» ? «show s as compared» :
      «end»
      «show own as compared»)
    «else if order»
    «show order as sorted»
    «end»
})
const theCount = $derived(counted(theFound.length, $theSearch, «quoted one», «quoted many»))
«end»
