import { among } from '../given'
import type { «pascal t.name» } from '../things/«file t.name»'

export const «camel s.name» = among<«pascal t.name»>('«s.name»', '«s.set»')
