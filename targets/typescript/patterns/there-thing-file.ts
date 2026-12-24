«brought»

«if safe pascal name is pascal name»export «end»type «safe pascal name» = { id: number«each f in fields»; «camel f.name»«if not f.read»?«end»: «show f as type»«end» }
«if safe camel list.name is camel list.name»export «end»const «safe camel list.name» = «bring "there" from "given"»<«safe pascal name»>(«quoted list.name», { «each f in fields»«camel f.name»: «quoted f.name»«between», «end» })
«if not safe camel list.name is camel list.name»
export { «safe camel list.name» as «camel list.name» }
«end»
«if not safe pascal name is pascal name»
export type { «safe pascal name» as «pascal name» }
«end»
