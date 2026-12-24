<script lang="ts">
  // The bike shop as somebody sees it in an editor, and a walk through it. What is in it comes from shop.ts.
  import { onMount } from 'svelte'
  import Lane from './Lane.svelte'
  import { filled } from './scenes'
  import { STEPS, type View } from './steps'
  import type { Line, Run } from './shop'

  type Given = { lines: Record<string, Line[]>; paths: string[]; count: number }
  let { lines, paths, count }: Given = $props()
  let more: { files: Record<string, string>; runs: Record<string, Run> } | null = $state.raw(null), failed = $state(false)
  let at = $state(0), view: View = $state.raw(STEPS[0]!.views[0]!), file = $state('shop.given'), line = $state(0), trip = $state(0)
  let shut: Record<string, boolean> = $state({ 'out/window': true, 'out/desk/svelte/logic': true, 'out/desk/typescript/buttons': true, 'out/desk/typescript/sets': true, 'out/desk/typescript/things': true })
  let tree: HTMLElement, editor: HTMLElement

  const step = $derived(STEPS[at]!), run = $derived(view.run ? more?.runs[view.run] : undefined)
  const marks = $derived(run?.marks ?? {}), now = $derived({ ...lines, ...run?.lines }), text = $derived(run?.files[file] ?? more?.files[file])
  const open = $derived(now[file]), chosen = $derived(open?.find((l) => l.n === line && l.statement))
  const all = $derived([...new Set([...Object.keys(now), 'desk.given.lock', ...Object.keys(marks), ...paths])])
  /** The code of a clicked sentence: of its shortest file, as that says the most about it. */
  const code = $derived.by(() => {
    const all = (chosen?.files ?? []).map((f) => ({ f, text: run?.files[f] ?? more?.files[f] ?? '' })).filter((x) => x.text)
    const plain = (x: string) => x.replace(/<[^>]*>/g, '').length
    return all.sort((a, b) => plain(a.text) - plain(b.text))[0]
  })
  /** The sentences a file was made from. */
  const from = $derived(Object.entries(now).flatMap(([f, ls]) => ls.filter((l) => l.files.includes(file)).map((l) => ({ f, l }))))

  type Node = { name: string; path: string; inside?: Node[] }
  const grown = $derived.by(() => {
    const top: Node[] = []
    for (const p of all) {
      let here = top
      p.split('/').forEach((name, i, parts) => {
        const path = parts.slice(0, i + 1).join('/')
        let node = here.find((x) => x.path === path)
        if (!node) here.push((node = { name, path, ...(i < parts.length - 1 && { inside: [] }) }))
        here = node.inside ?? []
      })
    }
    const order = (xs: Node[]): Node[] => xs.sort((a, b) => Number(!!a.inside) - Number(!!b.inside) || 0).map((x) => (x.inside ? { ...x, inside: order(x.inside) } : x))
    return order(top)
  })

  function reveal(path: string) { path.split('/').slice(0, -1).forEach((_, i, parts) => { shut[parts.slice(0, i + 1).join('/')] = false }) }
  function look(path: string, n = 0) { file = path; line = n; if (view.app) view = { ...view, app: undefined }; reveal(path); requestAnimationFrame(() => { const row = tree?.querySelector('[aria-current]') as HTMLElement | null; if (row) tree.scrollTop = row.offsetTop - tree.clientHeight / 2; if (n) { const l = editor?.querySelector('.on') as HTMLElement | null; if (l) editor.scrollTop = l.offsetTop - editor.clientHeight / 2 } else if (editor) editor.scrollTop = 0 }) }
  function show(v: View) { view = v; trip++; if (v.file) look(v.file, v.line); if (v.app) view = v }
  function go(i: number) { at = i; show(STEPS[i]!.views[0]!) }
  /** The forms come first in the desk, and what to press is in the lists. */
  function lists(e: Event) { const w = (e.currentTarget as HTMLIFrameElement).contentWindow; w?.scrollTo(0, (w.document.querySelector('main section')?.getBoundingClientRect().top ?? 12) - 12) }
  const MARK = { new: 'new', changed: 'changed', yours: 'yours' }

  onMount(() => { fetch('site/inside.json').then((r) => { if (!r.ok) throw r; return r.json() }).then((x) => { more = x }, () => { failed = true }) })
</script>

{#snippet branch(nodes: Node[])}
  <ul>{#each nodes as n (n.path)}<li>{#if n.inside}<button type="button" class="dir" aria-expanded={!shut[n.path]} onclick={() => (shut[n.path] = !shut[n.path])}>{n.name}</button>{#if !shut[n.path]}{@render branch(n.inside)}{/if}
    {:else}<button type="button" class="file" class:given={n.name.endsWith('.given')} class:made={chosen?.files.includes(n.path)} aria-current={file === n.path && !view.app ? 'true' : undefined} onclick={() => look(n.path)}>{n.name}{#if marks[n.path]}<small class={marks[n.path]}>{MARK[marks[n.path]!]}</small>{/if}</button>{/if}</li>{/each}</ul>
{/snippet}
{#snippet drawing()}<svg class="drawing" viewBox="0 0 320 190" role="img" aria-label="A rough drawing of a board with three columns and a card held at an angle"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 14L104 11L106 178L10 180Z M114 12L208 14L206 180L116 177Z M218 13L309 11L311 179L216 178Z"/><path d="M22 48L94 46L95 74L23 75Z M126 47L197 48L196 76L127 74Z M126 86L196 85L197 113L125 114Z M228 47L300 46L299 75L229 74Z"/><path d="M60 98L132 112L127 141L54 127Z" stroke-width="3"/></g><g fill="currentColor" font-family="inherit" font-size="13"><text x="22" y="34">waiting</text><text x="126" y="34">started</text><text x="228" y="34">ready</text><text x="66" y="122" transform="rotate(11 66 122)">red bike</text></g></svg>{/snippet}
{#snippet link(path: string, n = 0)}<button type="button" class="link" onclick={() => look(path, n)}>{path.replace(/^out\//, '')}{n ? `, line ${n}` : ''}</button>{/snippet}

<div class="walk">
  <div class="tell"><p class="count">Step {at + 1} of {STEPS.length}</p><h2>{step.title}</h2>{#each step.text as t (t)}<p>{filled(t, { count })}</p>{/each}</div>
  <div class="steer"><div class="pick" role="group" aria-label="Try it">{#each step.views as v (v.name)}<button type="button" aria-pressed={view.name === v.name} onclick={() => show(v)}>{v.name}</button>{/each}</div>
    <div class="turns"><button type="button" class="plain" disabled={at === 0} onclick={() => go(at - 1)}>Back</button><button type="button" disabled={at === STEPS.length - 1} onclick={() => go(at + 1)}>Next{#if at < STEPS.length - 1}: {STEPS[at + 1]!.title}{/if}</button></div></div>
</div>

<div class="window ide">
  <div class="bar"><b>bike-shop</b>{#if run?.sketch}<span class="sketch">A sketch. Given can’t do this yet</span>{:else}<span>Real files, and what Given answered</span>{/if}</div>
  <div class="desk">
    <nav class="tree" aria-label="Files" bind:this={tree}>{@render branch(grown)}</nav>
    <div class="editor">
      {#if view.app}
        <div class="tab"><b>{view.app === 'desk' ? 'The front desk' : 'The shop window'}</b><span>Running</span></div>
        <iframe class="still" onload={lists} src="site/apps/bike-{view.app}.html" title={view.app === 'desk' ? 'The front desk, running' : 'The shop window, running'}></iframe>
      {:else}
        <div class="tab"><b>{file}</b><span>{open ? 'Click a line' : marks[file] === 'yours' ? 'Yours now' : file.startsWith('reference/') ? 'Something to go by' : file.endsWith('.lock') ? 'What Given remembers' : 'Made from your sentences'}</span></div>
        <div class="text" bind:this={editor}>
          {#if open}<ol class="given">{#each open as l (l.n)}<li value={l.n} class:gap={!l.html} class:on={l.n === line}>{#if l.statement}<button type="button" aria-pressed={l.n === line} onclick={() => (line = l.n)} class:deep={l.html.startsWith('  ')}>{@html l.html}</button>{:else}<span>{@html l.html}</span>{/if}</li>{/each}</ol>
          {:else if file.endsWith('.png')}{@render drawing()}
          {:else if text}<pre tabindex="0"><code>{@html text}</code></pre>
          {:else}<p class="wait">{failed ? 'The files didn’t load. Load the page again to see them.' : 'Opening the file.'}</p>{/if}
        </div>
      {/if}
    </div>
    <aside class="causes" aria-live="polite">
      {#if view.app}<h3>{view.app === 'desk' ? 'For whoever is at the desk' : 'For whoever walks past'}</h3><p>{view.app === 'desk' ? 'Made from desk.given and shop.given. Two repairs are started. Press “Start” on a third.' : 'Made from window.given and shop.given. It shows what’s ready, and has no buttons, because no sentence gives it any.'}</p><p class="quiet">Here on this page, both keep their repairs in your browser.</p>
      {:else if chosen}
        <h3>{chosen.kind}</h3><p>{chosen.does}</p>
        {#if chosen.read}<h4>Read as</h4><p class="read">{@html chosen.read}</p>{/if}
        {#if chosen.files.some((f) => f.endsWith('.png'))}<h4>The drawing</h4>{@render drawing()}{/if}
        {#if code}<h4>{code.f.startsWith('reference/') ? 'The toy' : 'The code'}</h4><p>{@render link(code.f)}</p><pre class="code" tabindex="0"><code>{@html code.text}</code></pre>{/if}
        {#if chosen.files.length > 1}<h4>{run?.sketch ? 'Also about it' : 'Also in'}</h4><ul>{#each chosen.files.filter((f) => f !== code?.f).slice(0, 6) as f (f)}<li>{@render link(f)}</li>{/each}</ul>{#if chosen.files.length > 7}<p class="quiet">And {chosen.files.length - 7} more, marked in the list of files.</p>{/if}{/if}
        {#if chosen.holds.length}<h4>What depends on it</h4><ul>{#each chosen.holds as h (h)}<li>{@html h}</li>{/each}</ul>{/if}
      {:else if open}<h3>{file}</h3><p>{file === 'shop.given' ? 'What’s true whichever app somebody uses.' : file.includes('.build.') ? 'What the app is made of. What it does is in the file beside it.' : file === 'bike-shop.given' ? 'All the apps, and where they run.' : 'One app: which parts of the shop it uses, and what’s on its page.'}</p><p class="quiet">Click a line to see what it causes.</p>
      {:else if file.endsWith('.lock')}<h3>What Given remembers</h3><p>A mark for each sentence, by its meaning, and for each check and file that came of it. If the marks are the same, there’s nothing to do.</p>
      {:else if file.startsWith('reference/')}<h3>Something to go by</h3><p>Yours, or made by your AI to try something. It tells the AI what you have in mind, and isn’t part of the app.</p>
      {:else}
        <h3>{marks[file] === 'yours' ? 'This file is yours' : 'Where this comes from'}</h3>
        {#if marks[file] === 'yours'}<p>Given leaves it as it is, and still holds it to your sentences.</p>{/if}
        {#if from.length}<ul>{#each from.slice(0, 5) as { f, l } (f + l.n)}<li>{@render link(f, l.n)}<p class="read">{@html l.html}</p></li>{/each}</ul>{:else}<p>The same in every app. It’s what the other files stand on.</p>{/if}
        {#if marks[file] !== 'yours'}<p class="quiet">Edit it, and it becomes yours.</p>{/if}
      {/if}
    </aside>
  </div>
  {#if view.trip}{#key trip}<Lane trip={{ ...view.trip, name: filled(view.trip.name, { count }), id: view.name }} />{/key}{/if}
  {#if run}<div class="terminal"><div class="bar"><b>{view.run === 'asked' ? 'You and your AI' : 'Terminal'}</b></div><pre tabindex="0"><code>{#if view.run !== 'asked'}<span class="rem">$</span>{' '}{/if}<b>{run.command}</b>{'\n'}{@html run.out}</code></pre></div>{/if}
</div>
