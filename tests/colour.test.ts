import { expect, test } from 'bun:test'
import { ask } from './given'

const contrast = (...of: number[][]) => ask<{ contrast: number }>({ ask: 'contrast', of }).contrast
const [BLACK, WHITE] = [[0, 0, 0], [255, 255, 255]]
test('contrast is as WCAG counts it, and never rounded up', () => {
  expect(contrast(BLACK!, WHITE!)).toBe(2100)
  expect(contrast(WHITE!, BLACK!)).toBe(2100)
  expect(contrast(WHITE!, WHITE!)).toBe(100)
  // The lightest grey that will do for words on white, and the one after it: 4.542 and 4.478.
  expect(contrast([0x76, 0x76, 0x76], WHITE!)).toBe(454)
  expect(contrast([0x77, 0x77, 0x77], WHITE!)).toBe(447)
  expect(contrast([255, 0, 0], WHITE!)).toBe(399)
  expect(contrast([0, 0, 255], [255, 255, 0])).toBe(800)
})
test('and compared with the same sum in JavaScript, for many colours', () => {
  const light = (c: number[]) => { const [r, g, b] = c.map((x) => x / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! + 0.05 }
  for (let i = 1; i <= 60; i++) {
    const [a, b] = [[i * 37 % 256, i * 101 % 256, i * 59 % 256], [i * 83 % 256, i * 29 % 256, i * 149 % 256]]
    expect(contrast(a, b)).toBe(Math.floor((Math.max(light(a), light(b)) / Math.min(light(a), light(b))) * 100 + 1e-6))
  }
})
