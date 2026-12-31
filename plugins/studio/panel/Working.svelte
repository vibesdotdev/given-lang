<script lang="ts">
  // What Given is doing now, what it asks, and what went wrong.
  import { tick } from 'svelte'
  import type { Work } from '../host/state.ts'
  import type { Link } from './link.ts'
  import Changes from './Changes.svelte'

  let { work, waiting, ask, link, refused }: { work: Work; waiting: number; ask: (what: string, o?: unknown) => void; link: Link; refused: (words: string) => void } = $props()

  let now = $state(Date.now())
  $effect(() => { const t = setInterval(() => (now = Date.now()), 1000); return () => clearInterval(t) })
  const minutes = $derived(Math.floor((now - work.since) / 60000))

  const title = $derived.by(() => {
    const how = work.trouble?.how
    if (work.asks?.length && how === 'stopped') return 'Only you can say this'
    if (how === 'by you') return 'You stopped it'
    if (how === 'gone') return 'Given ended in the middle of it'
    if (work.checks?.wrong.length && how) return work.checks.wrong.length === 1 ? 'One thing isn’t right yet' : `${work.checks.wrong.length} things aren’t right yet`
    if (how) return work.doing === 'run' ? 'The app didn’t start' : 'This didn’t work'
    if (work.question) return work.question.about === 'change' ? (work.kind === 'init' ? 'Write these Given files?' : work.agreed ? 'May your files say it like this?' : 'Is this what you mean?') : work.question.about === 'commands' ? 'May this run on your computer?' : work.question.about === 'answer' ? (work.kind === 'init' ? 'A design question' : 'A question before I build') : work.question.about === 'spec' ? 'Is this what should be built?' : work.question.about === 'layout' ? 'Is this how it should be made?' : 'Given has a question'
    return { init: 'Designing your Given files', change: 'Looking at how your files would change', build: 'Building', run: 'Starting the app' }[work.doing]
  })
  const said = $derived(work.said.at(-1) ?? '')

  let answers = $state<string[]>([])
  let words = $state('')
  const reply = (w: string) => { if (!ready) return; ask('answer', { id: work.question!.id, words: w }); words = '' }
  let all = $state(false)
  let card: HTMLElement
  // A question comes after minutes: bring it into view, and leave the keys with whoever is typing.
  const open = $derived(work.question?.id ?? (work.trouble ? -1 : 0))
  $effect(() => { if (open) tick().then(() => card?.scrollIntoView({ block: 'start', behavior: 'smooth' })) })

  // It pushes everything below it down. A click that was meant for something else must not become a yes.
  let seen = $state(0)
  const ready = $derived(open === seen)
  $effect(() => { const id = open; const t = setTimeout(() => (seen = id), 600); return () => clearTimeout(t) })

  const no = () => {
    if (work.question!.about === 'change' && !work.agreed && work.comment) refused(work.comment.words)
    ask('answer', { id: work.question!.id, yes: false })
  }
</script>

<section class={['card', { bad: work.trouble && !work.asks?.length }]} bind:this={card} aria-labelledby="working">
  <h2 id="working" role="status">{#if !work.trouble && !work.question}<span class="busy" aria-hidden="true"></span>{/if}{title}</h2>
  {#if work.comment}<blockquote>{work.comment.words}{#if work.comment.about}<small class="about" title={work.comment.about}>{work.comment.about}</small>{/if}</blockquote>{/if}

  {#if work.question?.about === 'answer'}
    <form onsubmit={(e) => { e.preventDefault(); if (words.trim()) reply(words) }}>
      <label>{work.question.text}{#if work.question.at}<small>{work.question.at}</small>{/if}<textarea rows="2" bind:value={words}></textarea></label>
      {#if work.question.suggest.length}<div class="go">{#each work.question.suggest as s, i (i)}<button type="button" class="plain" aria-disabled={!ready} onclick={() => reply(s)}>{s}</button>{/each}</div>{/if}
      <div class="go"><button aria-disabled={!ready || !words.trim()}>Answer</button><button type="button" class="plain" aria-disabled={!ready} onclick={() => reply('')}>You choose</button></div>
    </form>
  {:else if work.question}
    {#if work.question.about === 'change' && work.change}
      <Changes change={work.change} />
      <p>Nothing is written before you say yes.</p>
    {:else}
      {#if work.question.said}<pre>{work.question.said}</pre>{/if}
      <p>{work.question.text}</p>
    {/if}
    <div class="go">
      <button type="button" aria-disabled={!ready} onclick={() => ready && ask('answer', { id: work.question!.id, yes: true })}>{work.question.about === 'change' && !work.agreed ? (work.kind === 'init' ? 'Yes, write these files' : 'Yes, build it') : 'Yes'}</button>
      <button type="button" class="plain" aria-disabled={!ready} onclick={() => ready && no()}>{work.question.about === 'change' && !work.agreed ? 'No, I’ll say it differently' : 'No'}</button>
    </div>
  {:else if work.trouble}
    {#if work.asks?.length}
      <form onsubmit={(e) => { e.preventDefault(); ask('reply', { answers }) }}>
        {#each work.asks as a, i (i)}
          <label>{a.what}{#if a.at}<small>{a.at}</small>{/if}<textarea rows="2" bind:value={answers[i]}></textarea></label>
        {/each}
        <div class="go"><button disabled={!answers.some((x) => x?.trim())}>Answer</button><button type="button" class="plain" onclick={() => ask('leave')}>Leave it</button></div>
      </form>
    {:else}
      {#if work.checks?.wrong.length}
        <ul class="wrong">
          {#each work.checks.wrong as x, i (i)}
            <li><b>{x.says}</b><span>{x.why}</span>{#if x.from.length}<small>{x.from.join(', ')}</small>{/if}
              {#if x.shot}{#await link.shot(x.shot) then src}{#if src}<img {src} alt="How it looked then">{/if}{/await}{/if}</li>
          {/each}
        </ul>
        {#if work.checks.right}<p>{work.checks.right === 1 ? 'The other check is right.' : `${work.checks.right} checks are right.`}</p>{/if}
      {/if}
      {#if work.trouble.why}<p class="reason">{work.trouble.why}</p>{/if}
      <p>{work.kind !== 'change' ? '' : work.agreed ? 'Your files have the change, but the app isn’t finished. What you see may be the one from before.' : 'Your files are as they were.'}</p>
      <div class="go">
        <button type="button" onclick={() => ask('again')}>Try again</button>
        {#if work.kind === 'run'}<button type="button" class="plain" onclick={() => { ask('leave'); ask('build') }}>Build the app</button>{/if}
        <button type="button" class="plain" onclick={() => ask('leave')}>{waiting ? 'Go on with the next' : 'Leave it'}</button>
      </div>
    {/if}
  {:else}
    {#if said}<p class="said">{said}</p>{/if}
    {#if work.checks}
      <p class="checks"><b class="good">{work.checks.right} right</b>{#if work.checks.wrong.length}, <b class="took">{work.checks.wrong.length} not yet</b>{/if}</p>
    {/if}
    <div class="go"><span class="time">{minutes < 1 ? 'Since a moment ago' : minutes === 1 ? 'For a minute now' : `For ${minutes} minutes now`}</span><button type="button" class="link" onclick={() => ask('stop')}>Stop</button></div>
  {/if}

  {#if work.said.length > 1}
    <details bind:open={all}><summary>Everything Given said</summary>{#if all}<pre class="all">{work.said.join('\n')}</pre>{/if}</details>
  {/if}
</section>

<style>
  .card { display: grid; gap: .75rem; padding: 1rem; border: 1px solid var(--line); border-radius: .75rem; background: var(--tint); scroll-margin-top: 1rem; }
  .card.bad { border-color: color-mix(in srgb, var(--bad) 45%, var(--line)); }
  h2 { display: flex; align-items: center; gap: .625rem; margin: 0; font: 400 1.375rem/1.2 var(--book); letter-spacing: -.012em; }
  p { margin: 0; font-size: .9375rem; color: var(--quiet); overflow-wrap: anywhere; } p:empty { display: none; }
  .said, .reason { white-space: pre-wrap; color: var(--ink); max-height: 14rem; overflow: auto; }
  blockquote { margin: 0; padding-left: .75rem; border-left: 2px solid var(--go); white-space: pre-wrap; overflow-wrap: anywhere; }
  small { display: block; font-size: .8125rem; line-height: 1.45; color: var(--quiet); }
  .about { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }
  pre { margin: 0; padding: .75rem; max-height: 16rem; overflow: auto; font: 400 .8125rem/1.6 var(--code); white-space: pre-wrap; overflow-wrap: anywhere; background: var(--pane); border: 1px solid var(--line); border-radius: .5rem; }
  .busy { width: .625rem; height: .625rem; border-radius: 50%; background: var(--go); animation: breathe 1.6s ease-in-out infinite; }
  @keyframes breathe { 50% { opacity: .25; } }
  @media (prefers-reduced-motion: reduce) { .busy { animation: none; } }
  .wrong { list-style: none; margin: 0; padding: 0; display: grid; gap: .5rem; }
  .wrong li { display: grid; gap: .25rem; padding: .625rem .75rem; background: var(--pane); border: 1px solid var(--line); border-radius: .5rem; font-size: .9375rem; overflow-wrap: anywhere; }
  .wrong span { color: var(--quiet); } .wrong small { font-family: var(--code); } .wrong img { width: 100%; border-radius: .25rem; }
  .good { color: var(--good); } .took { color: var(--bad); }
  form { display: grid; gap: .75rem; } label { display: grid; gap: .375rem; font-weight: 500; } label small { font-family: var(--code); font-weight: 400; }
  .time { font-size: .875rem; color: var(--quiet); margin-right: auto; }
  summary { font-size: .875rem; color: var(--quiet); cursor: pointer; } details[open] summary { margin-bottom: .5rem; }
</style>
