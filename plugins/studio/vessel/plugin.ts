// Given Studio as an app in Vessel, the shell of Vibes Desktop. It is the same panel as in the browser, and it talks to a
// given-studio that runs on this computer. That one opens it, and says its own address: see VESSEL.md.
// Vessel checks these descriptions when it gets them. Its own package is big, so nothing here comes from it.
import { createRuntimeAsset, createRuntimePlugin, loader } from '@vibesdotdev/kernel'
import * as z from 'zod/v4'

const owner = { packageName: 'given-studio', entrypoint: './vessel.plugin' }

export const givenStudioApp = {
  kind: 'vessel/app',
  id: 'given.studio',
  name: 'Given Studio',
  description: 'See the app that Given made, click something, and say what should be different.',
  owner,
  identity: { glyph: 'lucide:sparkle', accent: 'teal' },
  category: 'app',
  launch: { type: 'vessel-surface', surfaceId: 'given.studio.surface', initialState: {} },
  availability: { status: 'unknown', summary: 'To open it, type given-studio in the folder of an app.' },
  defaultWindow: { x: 96, y: 64, width: 1240, height: 800, minWidth: 480, minHeight: 480 },
  instances: { policy: 'single' },
  tags: ['given', 'apps', 'studio'],
  workLocations: ['computer', 'vessel'],
  readinessAreaIds: [],
  setupStepIds: [],
}

export const givenStudioSurface = createRuntimeAsset({
  kind: 'vessel/surface',
  id: 'given.studio.surface',
  name: 'Given Studio',
  description: 'The app that Given made, and beside it what you say about it and what becomes of that.',
  label: 'Given Studio',
  surfaceKind: 'component',
  owner,
  // Nothing is kept with the window. The address has the secret of one start in it, and that belongs nowhere else.
  contract: { apiVersion: '1.0.0', stateSchemaId: 'given.studio.state', stateSchemaVersion: 1, stateSchema: z.object({}).strict() },
  activation: 'on-open',
  execution: 'host-trusted',
  requiredCapabilities: [],
  optionalCapabilities: [],
  primaryAudience: 'workspace-user',
  secondaryAudiences: ['builder'],
  technicalLanguagePolicy: 'hide',
  promotionGate: 'In the desktop, something in a running app is clicked, a comment is written, and the rebuilt app is shown.',
})

export const givenStudioPlugin = createRuntimePlugin({
  id: 'given-studio',
  name: 'Given Studio',
  description: 'Say what should be different in an app that Given made, by clicking on it.',
  dependencies: ['vessel'],
  descriptors: [givenStudioApp, givenStudioSurface],
  // Only read when the window opens: the desktop's host, which has no page, loads this file too.
  loaders: [loader(givenStudioSurface.id, { kind: 'vessel/surface', scope: 'browser' }, async () => ({ impl: (await import('./surface.ts')).default }))],
})
export default givenStudioPlugin
