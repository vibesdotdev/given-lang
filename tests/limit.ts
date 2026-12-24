// Bun gives a test 5 seconds. Many here start other programs, and how long that takes says how busy the computer is and nothing about the code.
// So no test passes or fails by how long it took: this only ends one that hangs. For the same reason a test waits for what has to happen, and not
// for a while.
import { setDefaultTimeout } from 'bun:test'

setDefaultTimeout(600_000)
