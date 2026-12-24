// The ways there are for people to say who they are, besides a link. Each is a plugin's, and what it has to do is in sign-in.ts.

«each p in logic.signing.proofs»
import { proof as «camel p.name» } from './«p.name»'
«end»
import type { Proof } from './sign-in'

export const proofs: Proof[] = [«each p in logic.signing.proofs»«camel p.name»«between», «end»]
