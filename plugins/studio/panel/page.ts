import './page.css'
import { mount } from 'svelte'
import Studio from './Studio.svelte'

// The secret comes after the #, which a browser never sends anywhere. It goes out of the address bar and the history at once, and
// stays with this tab, so that the page can be loaded again.
if (location.hash.length > 1) {
  sessionStorage.setItem('secret', location.hash.slice(1))
  history.replaceState(null, '', location.pathname)
}
const secret = sessionStorage.getItem('secret')
mount(Studio, { target: document.getElementById('studio')!, props: { address: secret ? `${location.origin}/#${secret}` : '' } })
