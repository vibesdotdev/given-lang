<script lang="ts">
  // The model on how.html. Where everything is comes from way.blood. What it shows of an AI is an example, and nothing here asks one.
  import { onMount } from 'svelte'
  import Board from './Board.svelte'
  import { open, type Place } from './way'
  import type { How } from './say'

  let { parts, levels }: How = $props()
  const STOPS = ['Words', 'Meaning', 'Code', 'Check', 'Memory', 'App']
  const NUMBER = ['No', 'One', 'Two', 'Three', 'Four', 'Five']
  const cfg = $state({ lang: 'en' as 'en' | 'es' | 'ja', limit: '3', keep: 'SQLite', level: 0 })
  const level = $derived(levels[cfg.level]!)
  const fill = (text: string) => text.replaceAll('#', cfg.limit).replaceAll('~', cfg.keep)
  const must = (id: string, all: string[]) => [...all, ...(id === 'board' ? level.more : [])].map(fill)
  /** All that counts about a part. Your wording isn't in it. */
  const meaning = (p: How['parts'][number]) => [p.id, fill(p.means), ...must(p.id, p.must), ...(p.id === 'board' ? [level.name, ...level.tech] : [])].join('\n')
  const asks = (p: How['parts'][number]) => (p.id === 'board' ? { tries: level.tries, asks: level.by !== 'You', stops: level.wrong } : { tries: 0, asks: p.id === 'look', stops: false })

  let places: Place[] = $state(parts.map(() => ({ x: 5, y: 0, doing: 'done', known: false, key: '' })))
  let chosen = $state('board'), made = $state('Choose something, and watch which parts are made again.'), built = $state(3)
  let way: Awaited<ReturnType<typeof open>> | undefined, frame = 0, last = 0, still = false

  const settled = $derived(places.every((p) => p.doing === 'done')), refused = $derived(places.some((p) => p.doing === 'refused'))
  const note = $derived(settled ? 'Built from approved parts' : refused || places.some((p) => p.doing === 'asking') ? 'Still the last one you approved' : 'Being made')

  function draw(now: number) {
    frame = 0
    if (!way) return
    const busy = way.step(last ? Math.min((now - last) / 1000, 0.25) : 0)
    last = now; places = way.places()
    if (busy) frame = requestAnimationFrame(draw)
    else { last = 0; if (places.every((p) => p.doing === 'done')) built = Number(cfg.limit) }
  }
  function run() {
    if (still && way) { for (let i = 0; i < 2000 && way.step(0.05); i++); places = way.places(); if (places.every((p) => p.doing === 'done')) built = Number(cfg.limit) }
    else if (!frame) { last = 0; frame = requestAnimationFrame(draw) }
  }
  function change(set: () => void) {
    set()
    if (!way) return
    const before = places.map((p) => p.key)
    const written = parts.filter((p, i) => way!.change(i, meaning(p), asks(p))).length
    const moved = way.places().filter((p, i) => p.key !== before[i]).length
    made = written ? `${NUMBER[written]} part${written > 1 ? 's are' : ' is'} made again. The other ${NUMBER[parts.length - written]!.toLowerCase()} stay as they were.`
      : moved ? 'Nothing is written again. You approved this before, so it comes from memory.' : 'The words changed and the meaning didn’t, so nothing is made again.'
    run()
  }
  function again() { parts.forEach((p, i) => way?.again(i, 0.3 + i * 0.45, asks(p))); made = 'All of it from the start, as if nothing was remembered.'; run() }
  function approve(i: number) { way?.approve(i); made = 'Approved. This part is remembered now, and used wherever you mean the same.'; run() }

  onMount(() => {
    still = matchMedia('(prefers-reduced-motion: reduce)').matches
    let gone = false
    open('site/how.wasm', parts.map(meaning)).then((w) => { if (gone) return; way = w; places = w.places(); if (!still) again() }, () => { made = 'The moving part didn’t load. The rest of this page works without it.' })
    return () => { gone = true; cancelAnimationFrame(frame) }
  })

  const says = (p: How['parts'][number], s: Place) => {
    const by = p.id === 'board' ? level.by : p.by
    if (s.doing === 'writing') return `${by} ${by.includes('and') || by === 'You' ? 'write' : 'writes'} it`
    if (s.doing === 'checking') return 'Run, and compared with what must be true'
    if (s.doing === 'back') return 'Refused, and sent back with the reason'
    if (s.doing === 'refused') return 'Refused. The one you had stays'
    if (s.doing === 'asking') return p.id === 'look' ? 'It can be read. Is it calm?' : 'It does all it must'
    if (s.doing === 'done') return `Kept${s.key ? ` as ${s.key}` : ''}`
    return s.x < 0.6 ? 'What you said' : s.known ? 'Remembered, so nobody writes it' : s.x < 1.5 ? 'One exact meaning' : 'Approved'
  }
  const LANGS = [['en', 'English'], ['es', 'Español'], ['ja', '日本語']] as const
</script>

{#snippet pick(legend: string, options: readonly (readonly [string, string])[], now: string, set: (v: string) => void)}
  <fieldset><legend>{legend}</legend><div class="pick">{#each options as [v, name] (v)}<button type="button" lang={v === 'es' || v === 'ja' ? v : undefined} aria-pressed={now === v} onclick={() => { if (now !== v) change(() => set(v)) }}>{name}</button>{/each}</div></fieldset>
{/snippet}
{#snippet takeover(tall: boolean)}
  <div class="pick" class:tall>{#each levels as l, i (l.name)}<button type="button" aria-pressed={cfg.level === i} onclick={() => { if (cfg.level !== i) change(() => { cfg.level = i; chosen = 'board' }) }}>{l.name}</button>{/each}</div>
{/snippet}

<section class="band night hero short"><header><h1>From your words to an app</h1>
<div><p>You say what you want. Given works out what must be true, and proves that the rules hold together. Then your AI writes the code, or you do. Only code that does what you said gets in.</p></div></header>
<div class="window way">
  <div class="bar"><b>How one app is made</b><span>A model of where Given is going. <a href="#today">What works today</a></span></div>
  <div class="heads"><button type="button" class="plain" onclick={again}>Play it again</button><ol>{#each STOPS as s, i (s)}<li style:left="{i * 20}%">{s}</li>{/each}</ol></div>
  {#each parts as p, i (p.id)}
    {@const s = places[i]!}
    <div class="part {s.doing}" class:open={chosen === p.id}>
      <button type="button" class="said" aria-expanded={chosen === p.id} aria-controls="must-{p.id}" onclick={() => (chosen = chosen === p.id ? '' : p.id)}><span lang={cfg.lang}>{fill(p.words[cfg.lang])}</span></button>
      <div class="way-side"><div class="rails" aria-hidden="true">
        <svg viewBox="0 0 100 40" preserveAspectRatio="none"><path class="rail" d="M0 20H100" /><path class="skip" d="M20 20Q50 -14 80 20" class:used={s.known && s.x < 4.5 && s.doing !== 'done'} /><path class="redo" d="M60 20Q50 46 40 20" class:used={s.doing === 'back' || s.doing === 'refused'} /><path class="gone" d="M0 20H{Math.max(0, Math.min(100, s.x * 20))}" class:hide={s.known && s.doing !== 'done'} /></svg>
        {#each STOPS as _, at (at)}<i style:left="{at * 20}%" class:past={s.x > at - 0.1 && !(s.known && s.doing !== 'done' && (at === 2 || at === 3))}></i>{/each}
        <b style:left="{s.x * 20}%" style:top="{50 - s.y * 42}%"></b></div>
        <p><span>{says(p, s)}</span>{#if s.doing === 'asking'}<button type="button" onclick={() => approve(i)}>Approve</button>{/if}</p></div>
      <div class="must" id="must-{p.id}" hidden={chosen !== p.id}>
        <div>{#if p.means}<h3>What it means</h3><p class="means">{@html fill(p.means)}</p>{/if}<h3>What must be true</h3><ul>{#each must(p.id, p.must) as m (m)}<li>{m}</li>{/each}</ul></div>
        <dl><div><dt>Written by</dt><dd>{p.id === 'board' ? level.by : p.by}</dd></div><div><dt>Checked</dt><dd>{p.check}</dd></div><div><dt>In</dt><dd><code>{p.file}</code></dd></div></dl></div>
    </div>
  {/each}
  <div class="turn"><div class="turns"><h2>Change something</h2>
    {@render pick('Your language', LANGS, cfg.lang, (v) => (cfg.lang = v as typeof cfg.lang))}
    {@render pick('How many at once', [['2', '2'], ['3', '3'], ['5', '5']], cfg.limit, (v) => { cfg.limit = v; chosen = 'limit' })}
    {@render pick('Where it’s kept', [['SQLite', 'SQLite'], ['Postgres', 'Postgres']], cfg.keep, (v) => { cfg.keep = v; chosen = 'keep' })}
    <fieldset><legend>Who writes the board</legend>{@render takeover(false)}</fieldset>
    <p class="made" aria-live="polite">{made}</p></div>
    <Board limit={built} {note} /></div>
</div></section>

<section class="band" id="inside" aria-labelledby="i-h"><header><h2 id="i-h">Take over as much as you like</h2>
<p>Most people never need more than the first of these. If you’re technical, you can say how the board is made, edit it, or write it yourself. What it must do stays the same, so your code is held to it too.</p></header>
<div class="inside"><div>{@render takeover(true)}</div>
<div class="window"><div class="bar"><b>page/Board.svelte</b><span>Written by: {level.by.toLowerCase().replace('ai', 'AI')}</span></div>
<div class="tech"><p>{parts[2]!.words.en}</p>{#each level.tech as t (t)}<p>{@html t}</p>{/each}</div>
<ol class="did">{#each level.did as [kind, text] (text)}<li class={kind}>{text}</li>{/each}</ol>
<pre tabindex="0"><code>{@html level.code}</code></pre></div></div></section>
