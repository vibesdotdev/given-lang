import { describe, expect, test } from 'bun:test'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { bloodPath, build, hold, read } from './given'
import { FULL, dir, growing, lock } from './helpers'

describe('generated Blood', () => {
  test('building step by step gives the same files as building once', () => growing('blood'), 60_000)

  test('a broken Blood rule is caught', async () => {
    const d = dir()
    build(read(FULL), 'blood', d, lock(), 2)
    const path = join(d, 'rules/s006.blood')
    writeFileSync(path, readFileSync(path, 'utf8').replace('x.user == it.id', 'x.id == it.id'))
    expect(Bun.spawnSync([bloodPath(), 'test'], { cwd: d }).exitCode).not.toBe(0)
    expect(hold(read(FULL), 'blood', d).wrong).toContain('behaves as the sentences say')
  })
})
