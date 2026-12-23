// What every target provides: a list of units. A unit is one generated file, plus everything its text
// depends on. The build keeps a file until what it depends on changes.

import type { Spec } from '../ir'

export type Unit = { path: string; from: unknown; text: () => string }
export type Target = { name: string; version: number; units: (spec: Spec) => Unit[] }
