// Puts the app on the page. This file is yours: once you change it, "given run" leaves it alone.

import { mount } from 'svelte'
import App from './«built»/App.svelte'
«if not logic.signing»
import * as logic from './«built»/logic/index'
«end»

«if logic.signing»
// People sign in by a link: the server says the first one, and "given run" says one for each person who is there.
«else»
// While you try it, ?as=1 in the address is being signed in as the person with id 1. What you publish has to sign
// people in for real, and then call me.signIn with who they are.
const { me } = logic as { me?: { signIn(id: number): void } }
if (import.meta.env.DEV && me) me.signIn(Number(new URLSearchParams(location.search).get('as') ?? 0))
«end»

mount(App, { target: document.body })
