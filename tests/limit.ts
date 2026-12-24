// Bun gives a test 5 seconds. Many here start other programs, and on a machine at GitHub the first of those takes 0.3 seconds one time and more
// than 5 the next, for the same code. A test that hangs still ends, and one that needs longer says so itself.
import { setDefaultTimeout } from 'bun:test'

setDefaultTimeout(30_000)
