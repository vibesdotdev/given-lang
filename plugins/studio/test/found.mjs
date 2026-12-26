// What a plugin says to a runtime, for a page that has no runtime.
import plugin from '/plugin.js'
const said = []
try {
  await plugin.onRegister(new Proxy({}, { get: (_, name) => (...what) => { said.push([name, ...what]) } }))
  const loads = said.flat().filter((x) => typeof x?.load === 'function')
  const load = loads[0]?.load ?? said.flat().find((x) => typeof x === 'function')
  window.found = { surface: (await load()).impl }
} catch (e) { window.failed = `${e.message}\n${e.stack}\n${JSON.stringify(said)}` }
