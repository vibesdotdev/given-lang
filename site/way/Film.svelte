<script lang="ts">
  // The film. It plays by itself, and everything in it can be pressed. How things move comes from way.blood.
  import { onMount, tick } from 'svelte'
  import { SCENES, type Card } from './scenes'
  import { mover } from './way'

  type Said = { html: string; code: string }
  /** `thing`, `start` and `limit` are sentences of the bike shop with their real code, `mine` is a piece somebody edited, and the others are what might be added. */
  type Told = { thing: Said; start: Said; limit: Said; mine: string; board: string; green: string; count: number; refusal: string }
  let { told }: { told: Told } = $props()

  const CARDS: Card[] = ['note', 'words', 'code', 'tries', 'pieces', 'app', 'window']
  let i = $state(0), beat = $state(0), t = $state(0), playing = $state(false), still = false, stage: HTMLElement
  let picked = $state(-1), old = $state(false)
  type Bike = { name: string; stage: 'waiting' | 'started' | 'ready' }
  const all = (): Bike[] => [{ name: 'Red city bike', stage: 'waiting' }, { name: 'Cargo bike', stage: 'started' }, { name: 'Blue racer', stage: 'started' }, { name: 'Folding bike', stage: 'ready' }]
  let bikes = $state(all()), refused = $state(false)
  const scene = $derived(SCENES[i]!), over = $derived(i === SCENES.length - 1 && t >= scene.lasts)

  const LISTS = $derived([['Waiting', 'waiting', 'Start'], ['Being repaired', 'started', 'Finish'], [i === 8 && beat > 0 ? 'Ready for you' : 'To collect', 'ready', 'Collected']] as const)
  const board = $derived(i === 5 && beat > 0), green = $derived((i === 6 && beat > 1) || (i === 7 && !old)), buttons = $derived(i !== 2 || beat > 0)
  const lit = $derived(i === 1 ? (picked < 0 ? beat : picked) : i === 2 ? (beat > 1 ? -1 : beat) : i === 3 ? 2 : i === 4 || i === 6 ? 3 : -1)
  const words = $derived([told.thing, told.start, told.limit].map((x) => x.html).slice(0, i === 0 ? beat : 3).concat(i === 4 ? [told.board] : i === 6 && beat > 0 ? [told.green] : []))
  const code = $derived(i === 8 ? told.mine : [told.thing, told.start, told.limit][Math.max(0, lit)]!.code)

  function press(bike: Bike) {
    if (bike.stage === 'waiting' && bikes.filter((b) => b.stage === 'started').length > 1) { refused = true; return }
    refused = false
    if (bike.stage === 'ready') bikes = bikes.filter((b) => b !== bike)
    else bike.stage = bike.stage === 'waiting' ? 'started' : 'ready'
  }
  function happens() { if (i === 3 && beat === 1) refused = true; if (i === 7) old = beat === 2 }

  let moves: Awaited<ReturnType<typeof mover>> | undefined, frame = 0, last = 0
  const cards = () => [...stage.querySelectorAll<HTMLElement>('[data-card]')]
  function place() {
    for (const el of cards()) {
      const k = CARDS.indexOf(el.dataset.card as Card) * 3
      el.style.transform = `translate(${moves!.at(k)}px, ${moves!.at(k + 1)}px)`; el.style.opacity = String(moves!.at(k + 2))
    }
  }
  function draw(now: number) {
    frame = 0
    const dt = last ? Math.min((now - last) / 1000, 0.25) : 0
    last = now
    const busy = moves?.step(dt) ?? false
    if (moves) place()
    if (playing) {
      t += dt
      const due = scene.beats.filter((x) => x <= t).length
      if (due > beat) { beat = due; happens() }
      if (t >= scene.lasts) { if (i < SCENES.length - 1) go(i + 1); else { t = scene.lasts; playing = false } }
    }
    if (busy || playing) frame = requestAnimationFrame(draw); else last = 0
  }
  const wake = () => { if (!frame) frame = requestAnimationFrame(draw) }

  async function go(n: number) {
    const was = new Map(cards().map((el) => [el.dataset.card, el.getBoundingClientRect()]))
    i = n; t = 0; picked = -1; old = false; refused = false; bikes = all(); beat = 0
    if (still || !playing) { beat = scene.beats.length; t = scene.lasts; happens(); if (i === 7) old = false }
    await tick()
    if (!moves || still) return
    for (const el of cards()) {
      const k = CARDS.indexOf(el.dataset.card as Card) * 3, from = was.get(el.dataset.card)
      el.style.transform = ''
      const to = el.getBoundingClientRect()
      moves.from(k, from ? from.left - to.left : 0, 0); moves.from(k + 1, from ? from.top - to.top : 28, 0); moves.from(k + 2, from ? 1 : 0, 1)
    }
    place(); wake()
  }
  function play() { if (playing) { playing = false; return } playing = true; if (t >= scene.lasts) void go(over ? 0 : Math.min(i + 1, SCENES.length - 1)); wake() }
  const step = (n: number) => { playing = false; void go(Math.max(0, Math.min(SCENES.length - 1, n))) }
  /** Whoever touches something wants to look at it, not have it taken away. */
  const touch = (does: () => void) => { playing = false; beat = scene.beats.length; does() }
  function key(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (e.key === 'ArrowRight') step(i + 1); else if (e.key === 'ArrowLeft') step(i - 1); else if (e.key === ' ' && !(e.target as HTMLElement).closest('button, a')) { e.preventDefault(); play() }
  }
  onMount(() => {
    still = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (still) { beat = scene.beats.length; t = scene.lasts } else { beat = 0; playing = true; wake() }
    mover('site/how.wasm', CARDS.length * 3).then((m) => { CARDS.forEach((_, k) => m.from(k * 3 + 2, 1, 1)); moves = m }, () => {})
    return () => cancelAnimationFrame(frame)
  })
</script>

<svelte:window onkeydown={key} />

{#snippet bike(b: Bike, does: string)}<li><span>{b.name}</span>{#if buttons}<button type="button" class:big={green && does === 'Start'} class:asked={refused && does === 'Start'} onclick={() => touch(() => press(b))}>{does}</button>{/if}</li>{/snippet}

<div class="film">
  <div class="caption" aria-live="polite">
    <h1>{scene.say}</h1><p>{scene.more}</p>
  </div>

  <div class="stage s{i + 1}" bind:this={stage}>
    {#each scene.show as card (card)}
      <div class="plate {card}" data-card={card}>
        {#if card === 'words'}
          <p class="name">{i === 9 ? 'Your sentences' : 'shop.given'}</p>
          <ol>{#each words as w, n (n)}<li class:now={n === lit} class:new={n === 3}>{#if i === 1}<button type="button" aria-pressed={n === lit} onclick={() => touch(() => (picked = n))}>{@html w}</button>{:else}{@html w}{/if}</li>{/each}</ol>
        {:else if card === 'code'}
          <p class="name">{i === 8 ? 'RepairsToCollect.svelte' : 'The code'}{#if i === 8 && beat > 0}<b>Yours</b>{/if}</p>
          <pre class:edited={i === 8 && beat > 0} class:before={i === 8 && beat === 0}><code>{@html code}</code></pre>
        {:else if card === 'tries'}
          <p class="name">Your AI</p>
          <ol>
            <li class:busy={beat === 0}><i></i>Writes a board</li>
            {#if beat > 0}<li class:busy={beat === 1} class:bad={beat > 1}><i></i>{beat === 1 ? 'Given drops a third bike on “Being repaired”' : 'The third bike stays there. That’s against your limit, so it goes back'}</li>{/if}
            {#if beat > 2}<li class:busy={beat === 3}><i></i>Writes it again</li>{/if}
            {#if beat > 3}<li class="good"><i></i>The third bike goes back to “Waiting”. This one is ready for you to look at</li>{/if}
          </ol>
        {:else if card === 'note'}
          {#if i === 5}<p class="name">board.png</p><svg viewBox="0 0 320 190" role="img" aria-label="A rough drawing of a board with three columns"><g fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 14L104 11L106 178L10 180Z M114 12L208 14L206 180L116 177Z M218 13L309 11L311 179L216 178Z"/><path d="M22 48L94 46L95 74L23 75Z M126 47L197 48L196 76L127 74Z M126 86L196 85L197 113L125 114Z M228 47L300 46L299 75L229 74Z"/></g><g fill="currentColor" font-size="15"><text x="22" y="35">waiting</text><text x="124" y="35">repairing</text><text x="228" y="35">collect</text></g></svg>
          {:else}<p class="speech">The Start button is easy to miss.</p>{/if}
        {:else if card === 'pieces'}
          <div class="grid" role="img" aria-label="{told.count} pieces, of which one is new">{#each { length: told.count } as _, n (n)}<i class:on={n === 17 && beat > 0} class:was={n === 17 && old}></i>{/each}</div>
          <div class="which" role="group" aria-label="The Start button"><button type="button" aria-pressed={old} onclick={() => touch(() => (old = true))}>Old one</button><button type="button" aria-pressed={!old} onclick={() => touch(() => (old = false))}>New one</button></div>
        {:else if card === 'app'}
          <p class="name">{i === 9 ? 'The front desk' : 'Your app'}</p>
          <div class="screen" class:board>{#each LISTS as [name, at, does] (at)}<section class:renamed={name === 'Ready for you'}><h2>{name}</h2><ul>{#each bikes.filter((b) => b.stage === at) as b (b.name)}{@render bike(b, does)}{/each}</ul></section>{/each}</div>
          {#if refused}<p class="refused" role="alert">{told.refusal}</p>{/if}
        {:else}
          <p class="name">The shop window</p><div class="screen"><section><h2>Ready to collect</h2><ul>{#each bikes.filter((b) => b.stage === 'ready') as b (b.name)}<li><span>{b.name}</span></li>{/each}</ul></section></div>
        {/if}
      </div>
    {/each}
  </div>

  <div class="controls">
    <button type="button" class="play" onclick={play} aria-label={over ? 'Play again' : playing ? 'Pause' : 'Play'}><svg viewBox="0 0 24 24" aria-hidden="true">{#if playing}<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />{:else if over}<path d="M12 5V1.5L6.5 6.5 12 11.500V8a5 5 0 1 1-5 5H4a8 8 0 1 0 8-8z" />{:else}<path d="M7.500 4.500v15l12-7.500z" />{/if}</svg></button>
    <ol>{#each SCENES as s, n (n)}<li><button type="button" aria-label="{n + 1}. {s.say}" aria-current={n === i ? 'step' : undefined} onclick={() => step(n)}><i style:transform="scaleX({n < i ? 1 : n > i ? 0 : Math.min(1, t / s.lasts)})"></i></button></li>{/each}</ol>
    <button type="button" class="plain" disabled={i === 0} onclick={() => step(i - 1)}>Back</button>
    {#if i < SCENES.length - 1}<button type="button" onclick={() => step(i + 1)}>Next</button>{:else}<a class="button" href="inside.html">Look inside</a>{/if}
    <p class="soon">{scene.soon ?? ''}</p>
  </div>
</div>
