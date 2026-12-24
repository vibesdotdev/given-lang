<script lang="ts">
  // One part of an app on its way from words to the app. Where it is comes from way.blood.
  import { onMount } from 'svelte'
  import { open, type Asks, type Place } from './way'
  type Trip = { id: string; name: string; asks?: Asks; known?: boolean }
  let { trip }: { trip: Trip } = $props()
  const STOPS = ['Line', 'Meaning', 'Code', 'Check', 'Memory', 'App']
  let s: Place = $state({ x: 5, y: 0, doing: 'done', known: false, key: '' }), ready = $state(false)
  let way: Awaited<ReturnType<typeof open>> | undefined, frame = 0, last = 0, still = false

  const says = $derived(s.doing === 'writing' ? 'Being written' : s.doing === 'checking' ? 'Run, and compared with the sentences' : s.doing === 'back' ? 'Refused. It goes back with the steps that went wrong' : s.doing === 'asking' ? 'It does all it must. Is it what you want?'
    : s.doing === 'refused' ? 'Refused. The app stays as it was' : s.doing === 'done' ? 'In the app' : s.known ? 'Made before, so nobody writes it again' : s.x > 3 ? 'Kept for next time' : 'Read')
  function draw(now: number) {
    frame = 0
    if (!way) return
    const busy = way.step(last ? Math.min((now - last) / 1000, 0.25) : 0)
    last = now; s = way.places()[0]!
    if (busy) frame = requestAnimationFrame(draw); else last = 0
  }
  function run() {
    if (still && way) { for (let i = 0; i < 2000 && way.step(0.05); i++); s = way.places()[0]! }
    else if (!frame) { last = 0; frame = requestAnimationFrame(draw) }
  }
  onMount(() => {
    still = matchMedia('(prefers-reduced-motion: reduce)').matches
    let gone = false
    open('site/how.wasm', ['']).then((w) => { if (!gone) { way = w; ready = true } }, () => {})
    return () => { gone = true; cancelAnimationFrame(frame) }
  })
  // What is known is approved first, unseen, so that it comes from memory now.
  $effect(() => {
    const { id, asks, known } = trip
    if (!ready || !way) return
    const none = { tries: 0, asks: false, stops: false }
    if (known) { way.change(0, id, none); for (let i = 0; i < 2000 && way.step(0.05); i++); way.change(0, 'other', none); for (let i = 0; i < 2000 && way.step(0.05); i++); way.change(0, id, none) }
    else { way.change(0, id, none); way.again(0, 0.2, asks ?? none) }
    run()
  })
</script>

<div class="lane {s.doing}"><p class="what">{trip.name}</p>
<div class="track"><div class="rails" aria-hidden="true">
  <svg viewBox="0 0 100 40" preserveAspectRatio="none"><path class="rail" d="M0 20H100" /><path class="skip" class:used={s.known && s.doing !== 'done'} d="M20 20Q50 -14 80 20" /><path class="redo" class:used={s.doing === 'back' || s.doing === 'refused'} d="M60 20Q50 46 40 20" /><path class="gone" class:hide={s.known && s.doing !== 'done'} d="M0 20H{Math.max(0, Math.min(100, s.x * 20))}" /></svg>
  {#each STOPS as _, at (at)}<i style:left="{at * 20}%" class:past={s.x > at - 0.1 && !(s.known && (at === 2 || at === 3))}></i>{/each}
  <b style:left="{s.x * 20}%" style:top="{50 - s.y * 42}%"></b></div>
  <ol aria-hidden="true">{#each STOPS as stop, at (stop)}<li style:left="{at * 20}%">{stop}</li>{/each}</ol></div>
<p class="is"><span role="status">{says}</span>{#if s.doing === 'asking'}<button type="button" onclick={() => { way?.approve(0); run() }}>Approve</button>{/if}</p></div>
