<script lang="ts">
  // The whole studio: the app, and beside it what you say about it and what becomes of that. The page of given-studio shows this,
  // and so does a window in Vibes Desktop. `address` is what given-studio shows when it starts; without one, it asks for it.
  import { tick, untrack } from 'svelte'
  import type { State } from '../host/state.ts'
  import type { FromApp, Pointed, ToApp } from '../point/pointed.ts'
  import { connect, readAddress, type Link } from './link.ts'
  import { called, inWords, pointed } from './words.ts'
  import Working from './Working.svelte'

  let { address = '' }: { address?: string } = $props()

  let given = $state.raw<State | null>(null)
  let lost = $state<'old' | 'away' | null>(null)
  let link = $state.raw<Link | null>(null)
  let typed = $state(''), badAddress = $state(false)

  function open(s: string) {
    const to = readAddress(s)
    badAddress = !to
    if (!to) return
    link?.close()
    lost = null
    link = connect(to, (s) => (given = s), (why) => (lost = why))
  }
  $effect(() => { const s = address; if (s) untrack(() => open(s)); return () => link?.close() })

  let problem = $state('')
  async function ask(what: string, o?: unknown) { problem = (await link?.ask(what, o)) ?? '' ; return !problem }

  // The app, which is at an origin of its own.
  let frame = $state<HTMLIFrameElement>()
  let pointing = $state(false)
  let it = $state.raw<Pointed | null>(null)
  let which = $state(0)
  const url = $derived(given?.app.url ?? '')
  const origin = $derived(url && new URL(url).hostname === '127.0.0.1' ? new URL(url).origin : '')
  const tell = (m: ToApp) => frame?.contentWindow?.postMessage(m, origin)

  function hear(e: MessageEvent) {
    if (!origin || e.origin !== origin || e.source !== frame?.contentWindow) return
    const m = e.data as FromApp
    // What comes when nobody asked to point isn't from a click.
    if (!pointing || !m) return
    if (m.given === 'off') point(false)
    if (m.given === 'pointed') { it = pointed(m as unknown as Record<string, unknown>); which = 0; pointing = false; box?.focus() }
  }
  function point(yes: boolean) {
    pointing = yes
    it = null
    tell({ given: yes ? 'point' : 'off' })
    if (yes) frame?.focus()
  }
  function around(i: number) { which = i; tell({ given: 'mark', which: i }) }

  /** After a build, the page that somebody was on is loaded again. When the app has gone elsewhere, it begins at its first page. */
  function loadAgain() {
    if (!frame) return
    pointing = false; it = null
    let came = false
    frame.addEventListener('load', () => (came = true), { once: true })
    tell({ given: 'again' })
    setTimeout(() => { if (!came && frame) frame.src = url }, 1500)
  }
  let shown = 0
  $effect(() => { const n = given?.app.started ?? 0; if (n !== shown) { if (shown) untrack(loadAgain); shown = n } })

  let words = $state(''), saw = $state('')
  let box = $state<HTMLTextAreaElement>()
  const busy = $derived(!!given?.work || !!given?.waiting.length)
  async function send(e?: Event) {
    e?.preventDefault()
    if (!words.trim()) return box?.focus()
    const about = it ? inWords(it, which) : saw.trim() ? `What was seen:\n${saw.trim()}` : ''
    // Emptied at once, because the next comment can begin before the studio has answered.
    const was = [words, saw]
    words = saw = ''
    if (await ask('comment', { words: was[0], about })) { if (it) point(false) }
    else if (!words) [words, saw] = was
  }
  const refused = (said: string) => { if (!words.trim()) words = said; tick().then(() => box?.focus()) }
  const keys = (e: KeyboardEvent) => { if (e.key === 'Escape' && pointing) { e.preventDefault(); point(false) } }
  const page = $derived(given?.app.places.find((p) => p.name === given?.app.look))
</script>

<svelte:window onmessage={hear} onkeydown={keys} />

<div class="given-studio">
  {#if !given || lost}
    <main class="alone">
      {#if lost === 'away'}
        <h1>The studio doesn’t answer</h1>
        <p>It was closed, or the computer is busy. As soon as it is back, this goes on.</p>
        <p>To start it again, type <code>given-studio</code> in the folder of your app, and use the new address that it shows.</p>
      {:else if link && !lost}
        <h1>Opening…</h1>
      {:else}
        <h1>Which app?</h1>
        {#if lost === 'old'}<p>This address was from an earlier start of the studio.</p>{/if}
        <p>In a terminal, type <code>given-studio</code> in the folder of your app. It shows an address. Copy all of it to here.</p>
        <form onsubmit={(e) => { e.preventDefault(); open(typed) }}>
          <label for="address">The address</label>
          <input id="address" bind:value={typed} placeholder="http://127.0.0.1:20000/#…" autocomplete="off" spellcheck="false" aria-invalid={badAddress} aria-describedby="address-help">
          <p id="address-help" class="took" role="alert">{badAddress ? 'That isn’t the whole address. It begins with http://127.0.0.1 and has a # in it.' : ''}</p>
          <button>Open the studio</button>
        </form>
      {/if}
    </main>
  {:else}
    <main class="app" aria-label="The app">
      <div class={['bar', { pointing }]}>
        {#if pointing}
          <span role="status">Click on what you mean. <span class="more">With the keyboard: the arrows, then Enter.</span></span>
          <button type="button" class="small plain" onclick={() => point(false)}>Stop pointing</button>
        {:else}
          {#if given.app.places.filter((p) => p.page).length > 1}
            <select aria-label="Which part of the app" value={given.app.look} onchange={(e) => { it = null; ask('look', { name: e.currentTarget.value }) }}>
              {#each given.app.places.filter((p) => p.page) as p (p.name)}<option value={p.name}>{p.name}</option>{/each}
            </select>
          {:else}<b>{given.folder}</b>{/if}
          {#if page}<a href={page.at} target="_blank" rel="noreferrer">Open on its own</a>{/if}
          {#if url}<button type="button" class="link" onclick={loadAgain}>Load again</button>{/if}
        {/if}
      </div>
      {#if url}
        <!-- It may do what an app does, but not take the studio's window to somewhere else. -->
        <iframe bind:this={frame} src={url} title="The app" sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads" allow="clipboard-write; fullscreen"></iframe>
      {:else if given.app.started}
        <div class="none">
          <h1>This app has no page to show here</h1>
          <p>Use it the way you always do. Then write what should be different, and paste what you saw.</p>
          {#if given.app.places.length}<dl>{#each given.app.places as p (p.name)}<dt>{p.name}</dt><dd><code>{p.at}</code></dd>{/each}</dl>{/if}
        </div>
      {:else}
        <div class="none"><h1>{given.work && !given.work.trouble ? 'Starting the app…' : 'The app isn’t running'}</h1></div>
      {/if}
    </main>

    <aside aria-label="What should be different">
      <h1 class="name"><svg viewBox="8 9 48 44" aria-hidden="true"><circle cx="32" cy="18.5" r="7.5" /><circle cx="17.5" cy="43.5" r="7.5" /><circle cx="46.5" cy="43.5" r="7.5" /></svg>Given Studio</h1>

      {#if given.work}
        {#key given.work.since}<Working work={given.work} waiting={given.waiting.length} {ask} link={link!} {refused} />{/key}
      {/if}

      <form class="write" onsubmit={send}>
        {#if url}
          {#if it}
            <div class="it">
              <div><b>{called(it.things[which])}</b><button type="button" class="link" onclick={() => point(false)}>Take away</button></div>
              {#if it.things.length > 1}
                <div class="around" role="group" aria-label="Or something around it">
                  {#each it.things as t, i (i)}{#if i !== which}<button type="button" class="chip" onclick={() => around(i)}>{called(t)}</button>{/if}{/each}
                </div>
              {/if}
            </div>
          {:else}
            <button type="button" class="plain wide" aria-pressed={pointing} onclick={() => point(!pointing)}>{pointing ? 'Now click on it in the app' : 'Point at something in the app'}</button>
          {/if}
        {/if}
        <label for="words">What should be different?</label>
        <textarea id="words" rows="3" bind:this={box} bind:value={words} maxlength="4000" placeholder={it ? 'This should…' : 'For example: done to-dos go to the bottom'} onkeydown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send(e) }}></textarea>
        {#if !url}
          <label for="saw">What you saw <span>(you can leave this empty)</span></label>
          <textarea id="saw" class="code" rows="4" bind:value={saw} maxlength="15000" spellcheck="false"></textarea>
        {/if}
        <button class="wide" disabled={!words.trim()}>{busy ? 'Put it in the list' : 'See how that would change'}</button>
        {#if problem}<p class="took" role="alert">{problem}</p>{/if}
      </form>

      {#if given.waiting.length}
        <section aria-labelledby="waiting"><h2 id="waiting">Next</h2>
          <ol>{#each given.waiting as c (c.id)}<li><span>{c.words}</span><button type="button" class="link" aria-label="Take away: {c.words}" onclick={() => ask('forget', { id: c.id })}>Take away</button></li>{/each}</ol>
        </section>
      {/if}
      {#if given.done.length}
        <section aria-labelledby="done"><h2 id="done">Before</h2>
          <ul>{#each given.done as d (d.id)}<li class={d.how}><span>{d.words}<small>{d.how === 'refused' ? 'You said no, so nothing was changed.' : d.checks ? `It is in the app. ${d.checks.right === 1 ? 'The check is' : `All ${d.checks.right} checks are`} right.` : 'It is in the app.'}</small>
            {#if d.after}<details><summary>What Given said about it</summary><p>{d.after}</p></details>{/if}</span></li>{/each}</ul>
        </section>
      {/if}
      {#if !given.work}
        <p class="quiet">Did you change the files yourself? <button type="button" class="link" onclick={() => ask('build')}>Build</button> <button type="button" class="link" onclick={() => ask('start')}>Start the app again</button></p>
      {/if}
    </aside>
  {/if}
</div>

<style>
  /* The site's colours. Light or dark is what the page or the program around this says with color-scheme. */
  .given-studio {
    --bg: light-dark(#ffffff, #0b1615); --ink: light-dark(#11211f, #e8f0ee); --quiet: light-dark(#53645f, #9fb1ac); --line: light-dark(#dce5e2, #243634); --tint: light-dark(#f3f7f6, #132522);
    --pane: light-dark(#ffffff, #101e1c); --go: light-dark(#0a5c58, #74d0c6); --on-go: light-dark(#ffffff, #06211f);
    --bad: light-dark(#b3261e, #ff9a8f); --bad-bg: light-dark(#fdf0ee, #35191a); --good: light-dark(#0a6d53, #7fd6b0); --good-bg: light-dark(#eaf6f1, #12302a);
    --key: light-dark(#0a6d69, #74d3c9); --typ: light-dark(#2354bd, #93bbff); --num: light-dark(#47660b, #bcd480);
    --book: Newsreader, Georgia, serif; --plain: Inter, system-ui, sans-serif; --code: 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace;
    container-type: size; height: 100%; min-height: 0; background: var(--bg); color: var(--ink); font: 400 1rem/1.6 var(--plain); -webkit-font-smoothing: antialiased; text-align: left;
    display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr) clamp(20rem, 30%, 27rem);
  }
  .given-studio :global(*) { box-sizing: border-box; min-width: 0; }
  .given-studio :global(:focus-visible) { outline: 2px solid var(--go); outline-offset: 2px; border-radius: .25rem; }
  .given-studio :global(button) { display: inline-flex; align-items: center; justify-content: center; min-height: 2.5rem; padding: .375rem 1rem; font: 500 .9375rem/1.25 var(--plain); color: var(--on-go); background: var(--go); border: 1px solid transparent; border-radius: .5rem; cursor: pointer; text-align: center; }
  .given-studio :global(button:hover) { background: color-mix(in srgb, var(--go) 86%, var(--ink)); }
  .given-studio :global(button:disabled) { color: var(--quiet); background: var(--tint); border-color: var(--line); cursor: default; }
  .given-studio :global(button.plain) { background: transparent; color: inherit; border-color: color-mix(in srgb, currentColor 35%, transparent); }
  .given-studio :global(button.plain:hover) { background: color-mix(in srgb, currentColor 9%, transparent); }
  .given-studio :global(button.link) { min-height: 1.75rem; padding: 0; font-weight: 400; background: none; border: 0; color: var(--quiet); font-size: .875rem; text-decoration: underline; text-underline-offset: .22em; text-decoration-color: color-mix(in srgb, currentColor 40%, transparent); white-space: nowrap; }
  .given-studio :global(button.link:hover) { color: var(--ink); }
  .given-studio :global(:is(textarea, input)) { width: 100%; padding: .5rem .75rem; font: 400 1rem/1.5 var(--plain); color: var(--ink); background: var(--pane); border: 1px solid color-mix(in srgb, var(--quiet) 70%, transparent); border-radius: .5rem; resize: vertical; }
  .given-studio :global(::placeholder) { color: var(--quiet); opacity: .8; }
  .given-studio :global(code) { font-family: var(--code); font-size: .875em; }
  .given-studio :global(.go) { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
  .given-studio :global(.took) { color: var(--bad); }

  h1, h2 { margin: 0; font: 400 1.75rem/1.15 var(--book); letter-spacing: -.02em; }
  h2 { font: 600 .875rem/1.5 var(--plain); letter-spacing: 0; color: var(--quiet); }
  p { margin: 0; }

  .app { display: grid; grid-template-rows: auto minmax(0, 1fr); min-height: 0; }
  .bar { display: flex; align-items: center; gap: 1.25rem; min-height: 3rem; padding: .25rem 1rem; border-bottom: 1px solid var(--line); font-size: .875rem; color: var(--quiet); }
  .bar > :first-child { margin-right: auto; } .bar b { font-weight: 500; color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bar a { color: inherit; text-underline-offset: .22em; text-decoration-color: color-mix(in srgb, currentColor 40%, transparent); white-space: nowrap; } .bar a:hover { color: var(--ink); }
  .bar select { font: inherit; color: var(--ink); background: var(--pane); border: 1px solid var(--line); border-radius: .375rem; padding: .25rem .5rem; }
  .bar.pointing { background: var(--go); color: var(--on-go); font-weight: 500; } .bar .more { opacity: .85; font-weight: 400; } .bar .small { min-height: 2rem; padding-block: .125rem; font-size: .875rem; white-space: nowrap; }
  .bar.pointing :global(:focus-visible) { outline-color: var(--on-go); }
  iframe { width: 100%; height: 100%; border: 0; background: #fff; color-scheme: normal; }
  .none { display: grid; align-content: center; justify-items: start; gap: 1rem; padding: 2rem; width: 100%; max-width: 38rem; margin-inline: auto; color: var(--quiet); } .none h1 { color: var(--ink); }
  dl { display: grid; grid-template-columns: auto 1fr; gap: .375rem 1rem; margin: 0; } dd { margin: 0; color: var(--ink); overflow-wrap: anywhere; }

  aside { display: flex; flex-direction: column; gap: 1.25rem; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: .75rem 1rem 1.5rem; border-left: 1px solid var(--line); }
  aside > * { flex: none; }
  .name { display: flex; align-items: center; gap: .5rem; font-size: 1.25rem; font-weight: 500; letter-spacing: -.015em; } .name svg { width: 1.125rem; fill: var(--go); }
  .write { display: grid; gap: .5rem; } .write label { font-weight: 600; margin-top: .25rem; } .write label span { font-weight: 400; color: var(--quiet); } .write p { font-size: .9375rem; }
  .write .code { font: 400 .8125rem/1.6 var(--code); }
  .wide { width: 100%; }
  .it { display: grid; gap: .5rem; padding: .625rem .75rem; border: 1px solid var(--go); border-radius: .5rem; background: var(--tint); } .it > div:first-child { display: flex; align-items: baseline; justify-content: space-between; gap: .75rem; } .it b { font-weight: 500; overflow-wrap: anywhere; } .it b::first-letter { text-transform: uppercase; }
  .around { display: flex; flex-wrap: wrap; align-items: center; gap: .375rem; }
  .given-studio .chip { min-height: 1.75rem; max-width: 100%; padding: .125rem .625rem; font-size: .8125rem; font-weight: 400; color: var(--quiet); background: var(--pane); border-color: var(--line); display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .given-studio .chip:hover { color: var(--ink); border-color: var(--quiet); background: var(--pane); }
  ol, ul { list-style: none; margin: .25rem 0 0; padding: 0; }
  li { display: flex; justify-content: space-between; align-items: baseline; gap: .75rem; padding: .5rem 0; border-top: 1px solid var(--line); overflow-wrap: anywhere; } li small { display: block; font-size: .8125rem; color: var(--quiet); } li.done small { color: var(--good); }
  details { font-size: .875rem; color: var(--quiet); } summary { cursor: pointer; } details p { white-space: pre-wrap; margin-top: .25rem; }
  .quiet { font-size: .875rem; color: var(--quiet); margin-top: auto; display: flex; flex-wrap: wrap; gap: 0 .75rem; align-items: center; }

  .alone { grid-column: 1 / -1; display: grid; align-content: center; gap: 1rem; padding: 2rem 1.25rem; width: 100%; max-width: 34rem; margin-inline: auto; overflow: auto; color: var(--quiet); } .alone h1 { color: var(--ink); font-size: 2.25rem; }
  .alone form { display: grid; gap: .5rem; } .alone label { font-weight: 600; color: var(--ink); } .alone form p:empty { display: none; } .alone button { justify-self: start; margin-top: .25rem; }

  /* In a small window the app is above, and what you say about it below. */
  .given-studio { container-name: studio; }
  @container studio (max-width: 52rem) {
    .app { grid-column: 1 / -1; grid-row: 1; height: 52cqh; } aside { grid-column: 1 / -1; grid-row: 2; border-left: 0; border-top: 1px solid var(--line); height: 48cqh; }
    .name, .bar .more { display: none; }
  }
</style>
