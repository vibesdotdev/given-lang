<!-- Written by hand for the tests. -->
<script lang="ts">
  import { place, thing } from './hands'

  type Guest = { id: number; name: string; chair: number }
  let { guests, places }: { guests: Guest[]; places: { chair: number[] } } = $props()

  const chairs = $derived(places.chair.filter((c) => c > 0))
  const standing = $derived(guests.filter((g) => !chairs.includes(g.chair)))
</script>

{#snippet one(guest: Guest)}
  <button type="button" class="guest" {@attach thing(guest)}>{guest.name} <small>chair {guest.chair}</small></button>
{/snippet}

<div class="room">
  <div class="table">Table</div>
  {#each chairs as chair, i (chair)}
    <div class="seat" style:grid-row={i < 3 ? 1 : 3} style:grid-column={1 + (i % 3)}>
      <button type="button" class="place" {@attach place({ chair })}>Chair {chair}</button>
      {#each guests.filter((g) => g.chair === chair) as guest (guest.id)}{@render one(guest)}{/each}
    </div>
  {/each}
</div>
<div class="seat">
  {#each places.chair.filter((c) => c === 0) as chair (chair)}
    <button type="button" class="place" {@attach place({ chair })}>Chair {chair}: not at the table</button>
  {/each}
  {#each standing as guest (guest.id)}{@render one(guest)}{/each}
</div>

<style>
  .room { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.5rem; }
  .table { grid-column: 1 / 4; grid-row: 2; padding: 1.5rem; border-radius: 3rem; background: var(--card); color: var(--ink); text-align: center; }
  .seat { display: grid; gap: 0.25rem; align-content: start; grid-template-columns: minmax(0, 1fr); margin-block: 0.5rem; }
  .place, .guest { min-height: 2.75rem; padding: 0.25rem; overflow-wrap: anywhere; background: var(--paper); color: var(--ink); }
  .place { border: 1px dashed var(--edge); }
  .guest { border: 1px solid var(--edge); }
</style>
