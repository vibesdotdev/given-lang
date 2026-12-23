import { describe, expect, test } from 'bun:test'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { read } from '../src/read'
import { build } from '../src/build'
import { bloodPath } from '../src/targets/blood.try'
import { blood } from '../src/targets/blood'
import { FULL, dir, growing, lock } from './helpers'

describe('generated Blood', () => {
  test('building step by step gives the same files as building once', () => growing(blood), 60_000)

  test('a broken Blood rule is caught', async () => {
    const d = dir()
    await build(read(FULL), blood, d, lock(), 2)
    const path = join(d, 'rules/s006.blood')
    writeFileSync(path, readFileSync(path, 'utf8').replace('x.user == it.id', 'x.id == it.id'))
    expect(Bun.spawnSync([bloodPath(), 'test'], { cwd: d }).exitCode).not.toBe(0)
  })
})
