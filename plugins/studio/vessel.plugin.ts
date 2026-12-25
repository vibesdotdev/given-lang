// Given Studio as an app in Vessel, the shell of Vibes Desktop. It is the same panel as in the browser, and it talks to a
// given-studio that runs on this computer. What the desktop has to allow for that is in VESSEL.md.
import { createRuntimeAsset, createRuntimePlugin, loader } from '@vibesdotdev/kernel'
import { vesselAppDescriptorSchema, vesselSurfaceDescriptorSchema } from '@vibesdotdev/vessel/schemas'
import * as z from 'zod/v4'

const owner = { packageName: 'given-studio', entrypoint: './Studio.svelte' }

export const givenStudioApp = vesselAppDescriptorSchema.parse({
  kind: 'vessel/app',
  id: 'given.studio',
  name: 'Given Studio',
  description: 'See the app that Given made, click something, and say what should be different.',
  owner,
  identity: { glyph: 'lucide:sparkle', accent: 'teal' },
  category: 'app',
  launch: { type: 'vessel-surface', surfaceId: 'given.studio.surface', initialState: {} },
  availability: { status: 'unknown', summary: 'It asks for the address that given-studio shows.' },
  defaultWindow: { x: 96, y: 64, width: 1240, height: 800, minWidth: 480, minHeight: 480 },
  // The desktop may only show one address, so there is one app at a time.
  instances: { policy: 'single' },
  tags: ['given', 'apps', 'studio'],
  workLocations: ['computer', 'vessel'],
  readinessAreaIds: [],
  setupStepIds: [],
})

export const givenStudioSurface = createRuntimeAsset(vesselSurfaceDescriptorSchema.parse({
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
}))

export const givenStudioPlugin = createRuntimePlugin({
  id: 'given-studio',
  name: 'Given Studio',
  description: 'Say what should be different in an app that Given made, by clicking on it.',
  dependencies: ['vessel'],
  descriptors: [givenStudioApp, givenStudioSurface],
  loaders: [loader(givenStudioSurface.id, { kind: 'vessel/surface', scope: 'browser' }, async () => ({ impl: (await import('./panel/Studio.svelte')).default }))],
})
export default givenStudioPlugin
