// The panel as a window of the desktop. The desktop has a Svelte of its own, and only gives this a place to be in.
import { mount, unmount } from 'svelte'
import Studio from '../panel/Studio.svelte'

declare const STYLES: string // of the panel, put in by build.mjs
interface Given { launchInput?: { address?: unknown } }
const addressIn = (g: Given) => (typeof g.launchInput?.address === 'string' ? g.launchInput.address : '')

export default {
  mount(target: HTMLElement, given: Given) {
    const style = document.createElement('style')
    style.textContent = STYLES
    const room = document.createElement('div')
    room.style.height = '100%'
    target.append(style, room)
    let address = addressIn(given)
    let panel = mount(Studio, { target: room, props: { address } })
    return {
      /** Another given-studio was started, or the same one again: it has another address. */
      update(next: Given) {
        const now = addressIn(next)
        if (!now || now === address) return
        address = now
        void unmount(panel)
        panel = mount(Studio, { target: room, props: { address } })
      },
      async unmount() { await unmount(panel); target.replaceChildren() },
    }
  },
}
