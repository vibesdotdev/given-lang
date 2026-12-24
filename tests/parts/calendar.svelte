<!-- Written by hand for the tests. -->
<script lang="ts">
  import { place, thing } from './hands'

  type Workout = { id: number; day: string; kind: 'run' | 'swim' | 'rest' }
  let { workouts }: { workouts: Workout[] } = $props()

  const days = Array.from({ length: 30 }, (_, i) => `2026-06-${String(i + 1).padStart(2, '0')}`)
  const elsewhere = $derived(workouts.filter((w) => !days.includes(w.day)))
</script>

<p>June 2026</p>
<ol>
  {#each days as day, i (day)}
    <li>
      <button type="button" aria-label="{i + 1} June 2026" {@attach place({ day })}>{i + 1}</button>
      {#each workouts.filter((w) => w.day === day) as w (w.id)}<div class="one" {@attach thing(w)}><time datetime={w.day}>{i + 1} June</time> {w.kind}</div>{/each}
    </li>
  {/each}
</ol>
{#each elsewhere as w (w.id)}<div class="one" {@attach thing(w)}><time datetime={w.day}>{w.day || 'no day'}</time> {w.kind}</div>{/each}

<style>
  ol { display: grid; grid-template-columns: repeat(auto-fill, minmax(5.5rem, 1fr)); gap: 0.25rem; margin: 0; padding: 0; list-style: none; }
  li { border: 1px solid var(--line); }
  button { width: 100%; min-height: 2.75rem; border: 0; background: var(--paper); color: var(--ink); text-align: left; }
  .one { padding: 0.25rem; background: var(--card); color: var(--ink); overflow-wrap: anywhere; }
</style>
