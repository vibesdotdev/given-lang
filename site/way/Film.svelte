<script lang="ts">
  // The film. It plays by itself, and everything in it can be pressed. How things move comes from way.blood.
  import { onMount, tick } from 'svelte'
  import { CHAPTERS, filled, SCENES, type Card } from './scenes'
  import { mover } from './way'
  import type { Told } from './dinner'
  let { told }: { told: Told } = $props()

  const CARDS: Card[] = ['words', 'app', 'long', 'loose', 'exact', 'means', 'code', 'tested', 'dish', 'hole', 'setting', 'sees', 'pieces', 'note', 'tries', 'can', 'cant']
  /** `running`: this scene goes on. `auto`: and then the next one comes. */
  let i = $state(0), beat = $state(0), t = $state(0), running = $state(false), auto = $state(true), still = false, stage: HTMLElement
  let guests = $state(['Anna', 'Ben', 'Chloe', 'Dan']), typed = $state(''), refused = $state(false)
  const scene = $derived(SCENES[i]!), id = $derived(scene.id), over = $derived(i === SCENES.length - 1 && t >= shown)

  /** The line that was added for a bigger table. Later slides show the program as `given now` says it. */
  const added = $derived(id === 'change' && beat > 0), bigger = $derived(i > SCENES.findIndex((x) => x.id === 'change') || added)
  const extra = $derived(added ? told.instead : id === 'tries' ? told.seats : id === 'tell' && beat > 0 ? told.button : '')
  const words = $derived([...told.lines.slice(0, 3), bigger && !added ? told.bigger : told.lines[3]!, ...(extra ? [extra] : [])])
  const lit = $derived(id === 'limit' ? 3 : extra ? 4 : -1)
  /** What is being talked about. A small screen has only that. */
  const current = $derived(scene.show.reduce<{ at: number; card?: Card }>((is, x) => (x.at <= t && x.at >= is.at ? x : is), { at: -1 }).card ?? scene.show[0]?.card)
  const chapter = $derived(CHAPTERS.findIndex((x) => x.scenes.includes(scene)))
  /** How far a chapter is, from 0 to 1. */
  const far = (n: number) => { const all = CHAPTERS[n]!.scenes, at = all.indexOf(scene); return n < chapter ? 1 : n > chapter ? 0 : (all.slice(0, at).reduce((x, y) => x + y.lasts, 0) + Math.min(t, scene.lasts)) / all.reduce((x, y) => x + y.lasts, 0) }

  function add() {
    const name = typed.trim()
    refused = Boolean(name) && guests.length >= (bigger ? 6 : 4)
    if (name && !refused) { guests = [...guests, name]; typed = '' }
  }
  const submit = (e: SubmitEvent) => { e.preventDefault(); const name = typed; touch(() => { typed = name; add() }) }
  function happens() {
    if ((id === 'limit' && beat === 1) || (id === 'change' && beat === 2)) typed = 'Eva'
    if ((id === 'limit' && beat === 2) || (id === 'change' && beat === 3)) add()
  }
  /** Who is on the list when a scene begins. */
  function begin(n: number) { typed = ''; refused = false; guests = ['Anna', 'Ben', 'Chloe', 'Dan', ...(n > SCENES.findIndex((x) => x.id === 'change') ? ['Eva'] : [])] }

  let moves: Awaited<ReturnType<typeof mover>> | undefined, frame = 0, last = 0
  const due = (card: Card) => t >= SCENES[i]!.show.find((x) => x.card === card)!.at
  /** What has just become due comes up from below. */
  const come = (el: HTMLElement) => { const k = CARDS.indexOf(el.dataset.card as Card) * 3; if (el.dataset.waits) { delete el.dataset.waits; moves!.from(k + 1, 28, 0); moves!.from(k + 2, 0, 1) } }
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
    if (running) {
      t = Math.min(t + dt * (small() && t < shown ? 0.7 : 1), scene.lasts) // a small screen loses one thing to show the next, so it leaves more time
      const now = scene.beats.filter((x) => x <= t).length
      if (now > beat) { beat = now; happens() }
      if (moves) for (const el of cards()) if (due(el.dataset.card as Card)) come(el)
      if (t >= scene.lasts) { if (auto && i < SCENES.length - 1) void go(i + 1); else running = auto = false }
    }
    if (busy || running) frame = requestAnimationFrame(draw); else last = 0
  }
  const wake = () => { if (!frame) frame = requestAnimationFrame(draw) }

  /** From when a scene has shown all it has. After that it only waits, for whoever reads slowly. */
  const shown = $derived(Math.max(0, ...scene.beats, ...scene.show.map((x) => x.at)))
  const small = () => !matchMedia('(min-width: 47.01rem)').matches
  /** Goes on to a moment of this scene, as if its time had come. */
  function skip(to: number) { t = to + 0.01; const n = scene.beats.filter((x) => x <= t).length; while (beat < n) { beat++; happens() } if (moves) for (const el of cards()) if (due(el.dataset.card as Card)) come(el); wake() }
  /** As it is when everything in the scene has happened. */
  function end() { while (beat < scene.beats.length) { beat++; happens() } t = scene.lasts; if (moves) for (const el of cards()) come(el) }
  async function go(n: number) {
    const was = new Map(cards().map((el) => [el.dataset.card, el.getBoundingClientRect()]))
    i = n; t = 0; beat = 0; begin(n)
    if (still && !small()) end() // a small screen has one thing at a time, so there it still takes its time
    await tick()
    if (!moves || still) return
    for (const el of cards()) {
      const k = CARDS.indexOf(el.dataset.card as Card) * 3, from = was.get(el.dataset.card)
      el.style.transform = ''
      const to = el.getBoundingClientRect()
      const waits = !from && !due(el.dataset.card as Card)
      if (waits) el.dataset.waits = '1'; else delete el.dataset.waits
      moves.from(k, from ? from.left - to.left : 0, 0); moves.from(k + 1, from ? from.top - to.top : 28, waits ? 28 : 0); moves.from(k + 2, from ? moves.at(k + 2) : 0, waits ? 0 : 1)
    }
    place(); wake()
  }
  function play() {
    if (running && !over) { running = auto = false; return }
    const done = over || t >= scene.lasts
    running = auto = true
    if (done) void go(i < SCENES.length - 1 ? i + 1 : 0)
    wake()
  }
  /** A film that plays goes on from there. One that doesn't shows that scene, and stops. */
  const step = (n: number) => { running = true; void go(Math.max(0, Math.min(SCENES.length - 1, n))); wake() }
  /** Nobody misses what they haven't seen: a scene that still has something to show, shows that first. A small screen shows one thing at a time. */
  function next() {
    if (t >= shown) { if (i < SCENES.length - 1) step(i + 1); return }
    if (!small()) { skip(shown); return }
    const card = Math.min(...scene.show.filter((x) => x.at > t && x.card !== current).map((x) => x.at)), here = scene.beats.filter((x) => x > t && x < card)
    skip(here.length ? here.at(-1)! : card < Infinity && scene.show.some((x) => x.at > card) ? card : shown)
  }
  /** What is gone back to has been seen, so it is all there. */
  async function back() { if (i === 0) return; running = true; await go(i - 1); skip(shown) }
  /** Whoever touches something wants to look at it, not have it taken away. */
  const touch = (does: () => void) => { if (running || t < scene.lasts) end(); running = auto = false; does(); wake() }
  function key(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if ((e.target as HTMLElement).closest('input')) return // that is typing
    if (e.key === 'ArrowRight') next(); else if (e.key === 'ArrowLeft') void back(); else if (e.key === ' ' && !(e.target as HTMLElement).closest('button, a')) { e.preventDefault(); play() }
  }
  onMount(() => {
    still = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (still) { auto = false } else { running = true; wake() }
    mover('site/how.wasm', CARDS.length * 3).then((m) => { CARDS.forEach((_, k) => m.from(k * 3 + 2, 1, 1)); moves = m; for (const el of cards()) if (!due(el.dataset.card as Card)) { el.dataset.waits = '1'; m.from(CARDS.indexOf(el.dataset.card as Card) * 3 + 2, 0, 0) } place() }, () => {})
    return () => cancelAnimationFrame(frame)
  })
</script>

<svelte:window onkeydown={key} />

<div class="film">
  <div class="middle" class:page={!scene.show.length}>
  <div class="caption">{#key i}<h1 aria-live="polite">{scene.say}</h1>{#if scene.more}<p class="more">{scene.more}</p>{/if}{/key}{#if scene.soon}<p class="soon">{scene.soon}</p>{/if}{#if id === 'end'}<p class="try-it"><a class="button" href="tour.html">Try it in your browser</a><a class="button plain" href="inside.html">Look inside a project</a></p>{/if}</div>

  <div class="stage s-{id}" bind:this={stage}>
    {#each scene.show as { card, says } (card)}
      <div class="part p-{card}" data-card={card} data-now={card === current ? 1 : undefined}>
      {#key i}<p class="label">{filled(says, told)}</p>{/key}
      <div class="plate is-{card}">
        {#if card === 'words'}
          <p class="name">dinner.given</p><ol class:counted={id === 'change'}>{#each words as w, n (n)}<li class:now={n === lit} class:gone={added && n === 3}>{@html w}</li>{/each}</ol>
        {:else if card === 'app'}
          {#if id === 'show'}
            <svg class="table" viewBox="0 0 320 230" role="img" aria-label="A table with six chairs. Anna, Ben, Chloe, Dan and Eva each have one"><rect class="top" x="70" y="75" width="180" height="80" rx="40" />{#each [[110, 42], [210, 42], [285, 115], [210, 188], [110, 188], [35, 115]] as [x, y], n (n)}<rect class:free={!guests[n]} x={x! - 31} y={y! - 17} width="62" height="34" rx="17" /><text {x} y={y! + 5}>{guests[n] ?? 'Free'}</text>{/each}</svg>
          {:else}
            <form class="screen" onsubmit={submit}><label>Name <input bind:value={typed} autocomplete="off" oninput={() => { if (running) running = auto = false }} /></label><button class:large={id === 'tell' && beat > 1}>Add guest</button></form>
            <h2 class:renamed={id === 'yours' && beat > 0}>{(id === 'yours' && beat > 0) || i > SCENES.findIndex((x) => x.id === 'yours') ? 'Who’s coming' : 'Guests'}</h2><ul class="guests">{#each guests as g, n (n)}<li>{g}</li>{/each}</ul>
            {#if refused}<p class="refused" role="alert">{told.refusal}</p>{/if}
          {/if}
        {:else if card === 'long'}
          <pre><code>{@html told.form}</code></pre><p class="rest">{told.long.toLocaleString('en-US')} lines in all</p>
        {:else if card === 'loose'}
          <p class="rough">The table only seats four.</p>
        {:else if card === 'exact'}
          <p class="exactly">{@html told.lines[3]}</p>{#if id === 'loose'}<p class="sum" class:yet={beat < 1}>If that’s not what you meant, you change it.</p>{/if}
        {:else if card === 'means'}
          <dl>{#each [['guests', 'The people on your list'], ['more than 4', 'Four is fine, five isn’t'], ['Never allow', 'If someone adds a fifth, say no']] as [part, is], n (part)}<div class:yet={beat <= n}><dt>{part}</dt><dd>{is}</dd></div>{/each}</dl><p class="sum" class:yet={beat < 4}>If it doesn’t understand a line, it stops and tells you.</p>
        {:else if card === 'code'}
          <p class="name">{id === 'yours' ? 'Guests.svelte' : 'TypeScript'}{#if id === 'yours' && beat > 0}<b>Yours</b>{/if}</p>
          <pre class:edited={id === 'yours' && beat > 0} class:before={id === 'yours' && beat === 0}><code>{@html id === 'yours' ? told.mine : told.code}</code></pre>{#if id === 'yours'}<p class="sum" class:yet={beat < 1}>From now on Given leaves this file alone, but it still checks your rules.</p>{/if}
        {:else if card === 'tested'}
          <ul class="checks">{#each ['Adding four guests works', 'Adding a fifth doesn’t'] as x, n (x)}<li class:yet={beat <= n}>{x}</li>{/each}</ul>
          <p class="sum" class:yet={beat < 3}>It ran {told.tried} checks like these, and they all passed.</p>
        {:else if card === 'dish'}
          <p class="exactly">{@html told.dish}</p>
        {:else if card === 'hole'}
          <ol class="steps"><li>Ben is bringing the salad</li><li class:yet={beat < 1}>Ben can’t come after all</li><li class:yet={beat < 2} class="wrong">The salad is still on the list, but nobody’s bringing it</li></ol>
          <p class="mend" class:yet={beat < 3}>So you add one more line: <span>{@html told.follows}</span></p>
        {:else if card === 'setting'}
          <pre><code><span class="c-comment"># ChatGPT, through OpenAI's Codex</span>{'\n'}GIVEN_COMMAND=<span class="c-string">"codex exec -"</span>{'\n\n'}<span class="c-comment"># One that runs on your own computer</span>{'\n'}GIVEN_COMMAND=<span class="c-string">"ollama run llama3.2"</span></code></pre>
        {:else if card === 'sees'}
          <ul class="checks"><li>What you wrote</li><li class="no">Not the code</li><li class="no">Not your guests</li></ul>
          <p class="sum">When Given asks Claude Code, it can’t open your files. If you use another AI, check that yourself.</p>
        {:else if card === 'pieces'}
          <div class="grid" role="img" aria-label="{told.count} files, of which {told.changed} changed">{#each { length: told.count } as _, n (n)}<i class:fresh={(n === 7 || n === 10) && beat > 0}></i>{/each}</div>
        {:else if card === 'note'}
          {#if id === 'show'}<svg viewBox="0 0 320 230" role="img" aria-label="A rough drawing of a table with six chairs around it"><g fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M104 78C150 70 190 74 222 77C256 82 258 146 224 153C180 159 140 156 101 154C62 148 64 84 104 78Z"/><path d="M92 28L128 30L127 58L91 56Z M192 30L229 27L230 57L194 58Z M270 98L302 100L300 132L269 130Z M193 174L228 175L226 204L192 202Z M91 176L127 173L129 203L93 204Z M18 99L51 97L52 131L20 130Z"/></g><text x="162" y="122" text-anchor="middle" font-size="19" fill="currentColor">table</text></svg>
          {:else}<p class="speech">The button’s hard to find.</p>{/if}
        {:else if card === 'tries'}
          <ol>
            <li class:busy={beat === 0}><i></i>It draws a table with chairs</li>
            {#if beat > 0}<li class:busy={beat === 1} class:wrong={beat > 1}><i></i>{beat === 1 ? 'Given tries to add guests' : 'There are seven chairs, but you said six guests. It has to try again'}</li>{/if}
            {#if beat > 2}<li class:busy={beat === 3}><i></i>It draws a new one</li>{/if}
            {#if beat > 3}<li class="fine"><i></i>Six chairs. You have a look, and decide if you want it</li>{/if}
          </ol>
        {:else if card === 'can'}
          <ul class="checks"><li>Web apps with forms, lists, buttons and several pages</li><li>Rules, like the one about the table</li><li>Saving everything in a database</li></ul>
        {:else}
          <ul class="checks"><li class="no">People signing in to your app</li><li class="no">Putting your app online. For now you do that yourself</li><li class="no">Special things like a seating plan, unless a programmer makes them</li></ul>
        {/if}
      </div></div>
    {/each}
  </div>
  </div>

  <div class="controls">
    <button type="button" class="play" onclick={play} aria-label={over ? 'Play again' : running ? 'Pause' : 'Play'}><svg viewBox="0 0 24 24" aria-hidden="true">{#if running && !over}<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />{:else if over}<path d="M12 5V1.5L6.5 6.5 12 11.500V8a5 5 0 1 1-5 5H4a8 8 0 1 0 8-8z" />{:else}<path d="M7.500 4.500v15l12-7.500z" />{/if}</svg></button>
    <ol>{#each CHAPTERS as c, n (c.name)}<li style:flex-grow={c.scenes.length}><button type="button" aria-current={n === chapter ? 'step' : undefined} onclick={() => step(SCENES.indexOf(c.scenes[0]!))}><i><b style:transform="scaleX({far(n)})"></b></i><span>{c.name}</span></button></li>{/each}</ol>
    <button type="button" class="plain" disabled={i === 0} onclick={back}>Back</button>
    <button type="button" class="next" disabled={over} onclick={next}>Next<i style:transform="scaleX({running && auto && i < SCENES.length - 1 ? t / scene.lasts : 0})"></i></button>
  </div>
</div>
