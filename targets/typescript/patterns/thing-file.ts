«brought»

export type «pascal name» = { id: number«each f in fields»; «camel f.name»: «show f as type»«end» }
export const «camel list.name» = «if single»«bring "single" from "given"»«else»«bring "table" from "given"»«end»<«pascal name»>('«list.name»', «show blank as row»«if start», «show start as row»«end»)
