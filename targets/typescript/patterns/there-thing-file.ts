«brought»

export type «pascal name» = { id: number«each f in fields»; «camel f.name»«if not f.read»?«end»: «show f as type»«end» }
export const «camel list.name» = «bring "there" from "given"»<«pascal name»>(«quoted list.name», { «each f in fields»«camel f.name»: «quoted f.name»«between», «end» })
