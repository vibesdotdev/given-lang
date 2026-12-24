// What a page shows. Everything here has only what whoever is asking may see, except what is called all_…, which is for what has to go by all there is.

import './who-sees'
import { seen«if logic.numbers», seenNumber«end» } from './seen'
«each t in logic.things»
import { «camel t.list.name» as all_«camel t.list.name» } from './things/«file t.name»'
«end»
«each s in logic.sets»
import { «camel s.name» as all_«camel s.name» } from './sets/«file s.name»'
«end»
«each n in logic.numbers»
import { «camel n.name» as all_«camel n.name» } from './numbers/«file n.name»'
«end»

export { «each t in logic.things»all_«camel t.list.name»«between», «end»«each s in logic.sets», all_«camel s.name»«end» }
«each t in logic.things»
«if safe camel t.list.name is camel t.list.name»export «end»const «safe camel t.list.name» = seen(all_«camel t.list.name»)
«if not safe camel t.list.name is camel t.list.name»
export { «safe camel t.list.name» as «camel t.list.name» }
«end»
«end»
«each s in logic.sets»
«if safe camel s.name is camel s.name»export «end»const «safe camel s.name» = seen(all_«camel s.name»)
«if not safe camel s.name is camel s.name»
export { «safe camel s.name» as «camel s.name» }
«end»
«end»
«each n in logic.numbers»
«if safe camel n.name is camel n.name»export «end»const «safe camel n.name» = seenNumber(all_«camel n.name»)
«if not safe camel n.name is camel n.name»
export { «safe camel n.name» as «camel n.name» }
«end»
«end»
