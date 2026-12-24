// Where things are kept. Until "connect" says where each of these is, they are only remembered.

import { keep } from './given'
«each p in logic.places»
import { «camel p.thing.list.name» } from './things/«file p.thing.name»'
«end»

«each p in logic.places»
keep('«p.source»', «camel p.thing.list.name», '«p.table»')
«end»
