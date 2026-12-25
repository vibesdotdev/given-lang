<script lang="ts">
  // How the Given files would change, file by file.
  import type { Change } from '../host/state.ts'
  import { coloured } from './words.ts'
  let { change }: { change: Change } = $props()

  interface Line { how: 'was' | 'now' | 'new' | 'same'; text: string }
  interface Part { why: string; line: number; lines: Line[] }
  const files = $derived.by(() => {
    const all = new Map<string, { isNew: boolean; parts: Part[] }>()
    for (const r of [...change.rewrite].sort((a, b) => a.line - b.line)) {
      if (!all.has(r.file)) all.set(r.file, { isNew: false, parts: [] })
      // A line that is added comes together with the one before it, which stays as it was.
      const now = r.now === '' ? [] : r.now.split('\n')
      const stays = now.indexOf(r.was)
      const lines: Line[] = now.map((text, i) => ({ how: i === stays ? 'same' : stays < 0 && r.was.trim() ? 'now' : 'new', text }))
      if (stays < 0 && r.was.trim()) lines.unshift({ how: 'was', text: r.was })
      all.get(r.file)!.parts.push({ why: r.why, line: r.line, lines: lines.filter((l) => l.text.trim() || l.how === 'same') })
    }
    for (const n of change.new) all.set(n.file, { isNew: true, parts: [{ why: '', line: 1, lines: n.text.trim().split('\n').map((text) => ({ how: 'new', text })) }] })
    return [...all]
  })
  const SAID = { was: 'Was', now: 'Now', new: 'New', same: '' }
</script>

{#each files as [file, { isNew, parts }] (file)}
  <section class="file" aria-label={file}>
    <h3><code>{file}</code>{#if isNew}<span>new</span>{/if}</h3>
    {#each parts as p, i (i)}
      {#if p.why}<p class="why">{p.why}</p>{/if}
      <div class="lines">
        {#each p.lines as l, j (j)}
          <div class="line {l.how}"><b>{!isNew && l.how !== p.lines[j - 1]?.how ? SAID[l.how] : ''}</b><span>{#each coloured(l.text) as bit, k (k)}{#if bit.is}<i class={bit.is}>{bit.text}</i>{:else}{bit.text}{/if}{/each}</span></div>
        {/each}
      </div>
    {/each}
  </section>
{/each}

<style>
  .file { border: 1px solid var(--line); border-radius: .625rem; overflow: hidden; background: var(--pane); }
  h3 { display: flex; align-items: center; gap: .5rem; margin: 0; padding: .5rem .875rem; font-size: .8125rem; font-weight: 500; border-bottom: 1px solid var(--line); }
  h3 code { font-family: var(--code); }
  h3 span { font-size: .75rem; color: var(--good); background: var(--good-bg); padding: 0 .5rem; border-radius: 1rem; }
  .why { margin: 0; padding: .625rem .875rem 0; font-size: .875rem; color: var(--quiet); }
  .lines { padding: .5rem 0 .625rem; }
  .lines + .why, .lines + .lines { border-top: 1px solid var(--line); }
  .line { display: grid; grid-template-columns: 2.25rem 1fr; gap: .625rem; padding: .25rem .875rem; font: 400 1.0625rem/1.45 var(--book); overflow-wrap: anywhere; white-space: pre-wrap; min-height: 1.45em; }
  .line b { font: 500 .75rem/1.55rem var(--plain); }
  .was { background: var(--bad-bg); } .was b { color: var(--bad); }
  .was span { text-decoration: line-through; text-decoration-color: color-mix(in srgb, var(--bad) 55%, transparent); text-decoration-thickness: 1px; }
  .now, .new { background: var(--good-bg); } :is(.now, .new) b { color: var(--good); }
  .same { color: var(--quiet); }
  i { font-style: normal; }
  .key { color: var(--key); font-weight: 600; } .typ { color: var(--typ); } .str, .num { color: var(--num); } .head { font: 600 1rem/1.45 var(--plain); color: var(--key); }
</style>
