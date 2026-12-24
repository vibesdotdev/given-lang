// Where things are kept. Until "connect" says where each of these is, they are only remembered.

import { keep } from './given'
«each p in logic.places»
import { «camel p.thing.list.name»«if not safe camel p.thing.list.name is camel p.thing.list.name» as «safe camel p.thing.list.name»«end» } from './things/«file p.thing.name»'
«end»

«each p in logic.places»
keep('«p.source»', «safe camel p.thing.list.name», '«p.table»')
«end»
