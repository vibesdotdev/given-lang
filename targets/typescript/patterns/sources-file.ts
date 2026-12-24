// Things that come from a source, and what has to stay true of them: sources('app.sources.json') connects them.

import './index'
«brought»

export { troubles } from './source'

export const sources = (path: string): (() => void) => «bring "follow" from "source"»(path, [
«each p in logic.places»
  { source: «quoted p.source», name: «quoted p.table», set: «quoted p.thing.list.name», table: «show p.thing.list as list»«if p.thing.single», single: true«end», fields: [«each f in p.thing.fields»«show f as source-field»«between», «end»] },
«end»
], () => {«if logic.promises»

«each p in logic.promises»
  // «p.said»
  «show p.what as limit»
«end»
«end»})
