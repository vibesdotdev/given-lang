// A small desktop in a page, from the same public packages as Vibes Desktop: a real runtime with the Vessel plugin and ours. It
// opens the studio's window from what the runtime knows, as the shell does. It isn't Vibes Desktop itself.
// @ts-nocheck: these packages are only there when somebody tests this (see desktop.test.mjs)
import { createRuntimePlugin, registerRuntimeEnvironment } from '@vibesdotdev/kernel'
import { ensureBrowserRuntime } from '@vibesdotdev/surface-sveltekit/surface-browser'
import { runtimeClientPlugin } from '@vibesdotdev/kernel/client/plugin'
import { canvasPlugin } from '@vibesdotdev/canvas'
import { vesselPlugin } from '@vibesdotdev/vessel/plugin'
import { getVibesVesselClient } from '@vibesdotdev/vessel/client'
import { resolveAppSurface } from '@vibesdotdev/vessel/shell'
import givenStudioPlugin from '/plugin.js'

const page = createRuntimePlugin({
  id: 'test.page', name: 'This page', description: 'The page that this test runs in.',
  onRegister: (runtime) => registerRuntimeEnvironment(runtime, {
    id: 'test.page', description: 'The page that this test runs in.', identity: { esm: true, typescript: false, nativeLoader: false, substrate: 'browser' },
    scope: { surface: 'browser', hardware: 'consumer', purpose: 'direct', lifecycle: 'persistent', hosting: { mode: 'local', owner: 'consumer' }, qualifiers: { dev: true } }, getEnv: () => undefined,
  }),
})
try {
  const runtime = await ensureBrowserRuntime({ environment: async () => page, plugins: [runtimeClientPlugin, canvasPlugin, vesselPlugin, givenStudioPlugin].map((p) => async () => p) })
  const vessel = await getVibesVesselClient(runtime)
  const app = vessel.apps().find((a) => a.id === 'given.studio')
  const surface = resolveAppSurface(app, { status: 'ready' })
  const component = await runtime.query('vessel/surface').withId(surface.surfaceId).resolve()
  if (!vessel.surfaces().some((s) => s.id === 'given.studio.surface')) throw new Error('Vessel has no such window')
  window.found = { surface: component }
} catch (e) { window.failed = `${e.message}\n${e.stack}` }
