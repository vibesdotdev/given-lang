// The studio in a window of Vibes Desktop. The desktop gets the plugin that comes with this program, and is told the address.
import { DesktopLaunchError, launchDesktop } from '@vibesdotdev/desktop-launch'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/** What went wrong and what to do about it, or nothing when the window is there. */
export async function openDesktop(dist: string, address: string): Promise<string> {
  const { version } = JSON.parse(readFileSync(join(dist, 'plugin.json'), 'utf8'))
  try {
    await launchDesktop({
      id: 'given-studio', name: 'Given Studio', icon: join(dist, 'icon.png'),
      plugins: [{ package: 'given-studio', version, from: join(dist, 'plugin.tgz') }],
      open: { app: 'given.studio', input: { address } },
      onStep: (s) => console.log(`${s} …`),
    })
    return ''
  } catch (e) {
    if (e instanceof DesktopLaunchError) return `${e.message}\n${e.hint}`
    return e instanceof Error ? e.message : String(e)
  }
}
