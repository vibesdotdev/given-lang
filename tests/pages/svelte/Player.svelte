<script>
  import { tick } from 'svelte'
  import { remove, set } from './store.js'
  import Switch from './Switch.svelte'
  let { p, teams, full = false } = $props()
  let place
  /** Whoever took this away goes on from the heading of the list. */
  const gone = async (run) => {
    const heading = place.closest('section').querySelector('h2')
    run()
    await tick()
    if (!place?.isConnected || document.activeElement === document.body || place.closest('[inert]')) heading.focus()
  }
</script>

<div bind:this={place}>
  <h3>{p.name}</h3>
  {#if full}
    <dl>
      {#each [['Team', teams.find((t) => t.id === p.team)?.name], ['Role', p.role], ['Score', p.score], ['Joined', p.joined]] as [what, is]}<div><dt>{what}</dt><dd>{is}</dd></div>{/each}
    </dl>
  {/if}
  <Switch label="Playing" on={p.playing} change={(on) => gone(() => set(p.id, { playing: on }))} />
  <label>Score <input type="number" required step="1" value={p.score} onchange={({ currentTarget: box }) => { if (box.reportValidity()) set(p.id, { score: +box.value }) }} /></label>
  {#if p.playing}<button onclick={() => gone(() => set(p.id, { playing: false }))}>Rest</button>{/if}
  <button onclick={() => gone(() => remove(p.id))}>Remove <span class="hidden">{p.name}</span></button>
</div>

<style>
  dl { display: flex; flex-wrap: wrap; gap: 1rem } dt { font-size: .8rem } dd { margin: 0 }
  .hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap }
</style>
