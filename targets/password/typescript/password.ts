// People say who they are with a password. What is kept of it is of no use to whoever finds that, and none of it is made up here: scrypt and the
// comparing are Node's own. What costs how much, and what a password may be, is in design/signing-in/README.md of Given.

import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { Busy, type Proof } from './sign-in'

const LEAST = 15, MOST = 256
/** What working one out costs: 2 to the power of `n`, `r` and `p`. It is kept beside each, so it can go up, and then each is made anew when its owner comes in. */
const COST = { n: 17, r: 8, p: 1 }
const LONG = 32

/** Two spellings of one letter are the same. Capitals and spaces do count. */
const letters = (x: string) => x.normalize('NFC')

// Each takes 128 MB for a moment, so there are never more than two at once.
const AT_ONCE = 2, QUEUE = 100
let going = 0
const waiting: (() => void)[] = []
async function worked(password: string, salt: Buffer, { n, r, p }: typeof COST): Promise<Buffer> {
  if (going >= AT_ONCE) {
    if (waiting.length >= QUEUE) throw new Busy('Too many people are signing in at this moment. Try again in a little while.')
    await new Promise<void>((go) => waiting.push(go)) // whoever goes gives this one their place
  } else going++
  try {
    return await new Promise((done, failed) => scrypt(letters(password), salt, LONG, { N: 2 ** n, r, p, maxmem: 256 * 2 ** n * r }, (e, x) => (e ? failed(e) : done(x))))
  } finally {
    const next = waiting.shift()
    if (next) next(); else going--
  }
}
const written = (cost: typeof COST, salt: Buffer, is: Buffer) => `scrypt ${cost.n} ${cost.r} ${cost.p} ${salt.toString('base64url')} ${is.toString('base64url')}`
function read(kept: string): { cost: typeof COST; salt: Buffer; is: Buffer } | undefined {
  const [kind, n, r, p, salt, is] = kept.split(' ')
  return kind === 'scrypt' && is ? { cost: { n: Number(n), r: Number(r), p: Number(p) }, salt: Buffer.from(salt!, 'base64url'), is: Buffer.from(is, 'base64url') } : undefined
}
/** What nobody has. Someone who isn't known is compared with this, so that it takes as long as for one who is. */
const NOBODY = { cost: COST, salt: randomBytes(16), is: randomBytes(LONG) }

// ---- what is too easy to guess

/** Keys beside each other, and what else people type when they have to type something long. */
const ROWS = ['abcdefghijklmnopqrstuvwxyz', '01234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm', 'azertyuiop', 'qsdfghjklm', 'wxcvbn', 'qwertzuiop', 'yxcvbnm', '1qaz2wsx3edc4rfv5tgb6yhn7ujm8ik9ol0p', '1q2w3e4r5t6y7u8i9o0p', 'qazwsxedcrfvtgbyhnujmikolp']
const WORDS = ['password', 'passwort', 'wachtwoord', 'motdepasse', 'contrasena', 'letmein', 'iloveyou', 'trustno', 'welcome', 'changeme', 'whatever', 'nothing', 'football', 'baseball', 'superman', 'princess', 'sunshine', 'dragon', 'monkey', 'master', 'shadow', 'admin', 'administrator', 'correcthorsebatterystaple', 'secret', 'login', 'signin', 'please', 'mypassword', 'this', 'is', 'my', 'the', 'and', 'for', 'very', 'long', 'strong', 'secure', 'safe', 'me', 'in', 'let', 'thisis', 'user', 'test', 'hello', 'world']
const turned = (x: string) => [...x].reverse().join('')
const EASY = [...ROWS, ...ROWS.map(turned)]
/** How much of it nobody could have thought of beforehand, counted in letters: without rows of keys, the words above, what they said of themselves, and what comes twice. */
function own(password: string, about: string[]): number {
  let left = letters(password).toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '')
  if (/^(.{1,20}?)\1+/u.test(left)) left = left.replace(/^(.{1,20}?)\1+/u, '$1') // one piece, again and again
  const theirs = about.flatMap((x) => letters(x).toLowerCase().split(/[^\p{L}\p{N}]+/u)).filter((x) => x.length > 2)
  for (const x of [...theirs, ...WORDS].sort((a, b) => b.length - a.length)) left = left.replaceAll(x, ' ')
  let many = 0
  for (const part of left.split(' ')) {
    for (let i = 0; i < part.length; ) {
      let run = 1
      for (const row of EASY) for (let n = part.length - i; n > run && n >= 3; n--) if (row.includes(part.slice(i, i + n))) { run = n; break }
      while (part[i + run] !== undefined && part[i + run] === part[i + run - 1]) run++
      many++ // a whole row of keys is as easy as one letter
      i += run
    }
  }
  return many
}

export const proof: Proof = {
  name: 'password',
  asks: [{ name: 'password', label: 'Password', type: 'password', fills: 'current-password' }],
  chooses: [{ name: 'password', label: `Choose a password of ${LEAST} letters or more. A few words that only you would put together are fine.`, type: 'password', fills: 'new-password' }],
  wrong({ password = '' }, about) {
    const long = [...letters(password)].length
    if (long < LEAST) return `A password has ${LEAST} letters or more, and this has ${long}.`
    if (long > MOST) return `A password has ${MOST} letters at most, and this has ${long}.`
    return own(password, about) < 6 ? 'That is easy to guess: it is mostly your own name or email, rows of keys, or words that many people take. Choose something that only you would think of.' : ''
  },
  async keep({ password = '' }) {
    const salt = randomBytes(16)
    return written(COST, salt, await worked(password, salt, COST))
  },
  async goes({ password = '' }, kept) {
    // One that is too long is never cut off, and nothing is worked out from it.
    if ([...password].length > MOST * 4) return false
    const its = kept === undefined ? undefined : read(kept)
    const { cost, salt, is } = its ?? NOBODY
    const right = timingSafeEqual(await worked(password, salt, cost), is) && !!its
    if (!right) return false
    return cost.n === COST.n && cost.r === COST.r && cost.p === COST.p ? true : this.keep({ password })
  },
  tries: [{ password: 'four teapots on Tuesday' }, { password: 'four teapots on tuesday' }],
}
