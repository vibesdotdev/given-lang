«brought»

«if safe pascal name is pascal name»export «end»type «safe pascal name» = { id: number«each f in fields»; «camel f.name»: «show f as type»«end» }
«if today»
«if where»
// Today is the day in «where».
«end»
export const «camel list.name» = «bring "calendar" from "day"»(«if where»«quoted where»«end»)
«else»
«if safe camel list.name is camel list.name»export «end»const «safe camel list.name» = «if single»«bring "single" from "given"»«else»«bring "table" from "given"»«end»<«safe pascal name»>('«list.name»', «show blank as row»«if start», «show start as row»«end»)
«if not safe camel list.name is camel list.name»
export { «safe camel list.name» as «camel list.name» }
«end»
«end»
«if not safe pascal name is pascal name»
export type { «safe pascal name» as «pascal name» }
«end»
