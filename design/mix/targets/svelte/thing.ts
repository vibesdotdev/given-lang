import { things } from '../given'

export type «pascal t.name» = { id: number«each f in t.fields»; «camel f.name»: «show f as type»«end» }
export const «camel t.set» = things<«pascal t.name»>('«t.set»')
