<!-- An AI wrote this, for "around a table like sketch.png". All below this line is as it came. -->
<script>
  import { thing, place } from './hands'

  let { guests, places } = $props()

  const seats = $derived(places.chair.filter((c) => c > 0))
  const waits = $derived(places.chair.filter((c) => !(c > 0)))
  const strays = $derived(guests.filter((g) => !places.chair.includes(g.chair)))

  // Clockwise from the top: one above, some right, one below, the others left.
  const right = $derived(Math.max(0, Math.ceil((seats.length - 2) / 2)))
  const middle = $derived(Math.max(1, right))

  function at(chair) {
    return guests.filter((g) => g.chair === chair)
  }

  function column(i) {
    if (i === 0 || i === right + 1) return 2
    return i <= right ? 3 : 1
  }

  function row(i) {
    if (i === 0) return 1
    if (i <= right) return i + 1
    if (i === right + 1) return middle + 2
    return middle + 1 - (i - right - 2)
  }

  function align(i) {
    if (column(i) === 2 || middle === 1) return 'center'
    if (row(i) === 2) return 'start'
    return row(i) === middle + 1 ? 'end' : 'center'
  }
</script>

{#snippet guest(it)}
  <div data-part="guest" {@attach thing(it)}>
    <strong>{it.name}</strong>
    <span>Chair {it.chair}</span>
  </div>
{/snippet}

<div data-part="room">
  <div data-part="ring">
    <div
      data-part="table"
      aria-hidden="true"
      style:grid-row="2 / {middle + 2}"
    ></div>
    {#each seats as chair, i (chair)}
      <div
        data-part="seat"
        data-column={column(i)}
        data-align={align(i)}
        style:grid-column={column(i)}
        style:grid-row={row(i)}
      >
        <div data-part="chair" aria-label="Chair {chair}" {@attach place({ chair })}>
          {#if at(chair).length === 0}{chair}{/if}
        </div>
        <div data-part="on">
          {#each at(chair) as it (it.id)}
            {@render guest(it)}
          {/each}
        </div>
      </div>
    {/each}
  </div>

  {#if waits.length > 0 || strays.length > 0}
    <div data-part="side">
      {#each waits as chair (chair)}
        <div data-part="wait">
          <div
            data-part="floor"
            aria-label="Not seated, chair {chair}"
            {@attach place({ chair })}
          ></div>
          <div data-part="label" aria-hidden="true">Not seated</div>
          <div data-part="list">
            {#each at(chair) as it (it.id)}
              {@render guest(it)}
            {/each}
          </div>
        </div>
      {/each}
      {#if strays.length > 0}
        <div data-part="list">
          {#each strays as it (it.id)}
            {@render guest(it)}
          {/each}
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  [data-part] {
    box-sizing: border-box;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  [data-part='room'] {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 1.5rem 3rem;
    width: 100%;
    color: var(--ink);
  }

  [data-part='ring'] {
    flex: 1 1 18rem;
    max-width: 34rem;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.6fr) minmax(0, 1fr);
    gap: 4px;
  }

  [data-part='table'] {
    grid-column: 2;
    align-self: center;
    width: 100%;
    aspect-ratio: 1;
    margin-block: 10%;
    border: 4px solid var(--ink);
    border-radius: 50%;
  }

  [data-part='seat'] {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-self: center;
    pointer-events: none;
  }

  [data-part='seat'][data-align='start'] {
    align-self: start;
  }

  [data-part='seat'][data-align='end'] {
    align-self: end;
  }

  /* As high as it is wide, and higher when a long name needs it. */
  [data-part='seat']::before {
    content: '';
    grid-area: 1 / 1;
    padding-top: 100%;
  }

  /* The chairs above and below are as wide as those at the sides. */
  [data-part='seat'][data-column='2'] {
    justify-self: center;
    width: 62.5%;
  }

  [data-part='chair'] {
    grid-area: 1 / 1;
    display: grid;
    place-items: center;
    min-height: 44px;
    padding: 10%;
    border: 3px solid var(--ink);
    border-radius: 999px;
    background: var(--paper);
    color: var(--quiet);
    font-size: 1.125rem;
    text-align: center;
    pointer-events: auto;
  }

  [data-part='on'] {
    grid-area: 1 / 1;
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 7px;
    pointer-events: none;
  }

  [data-part='guest'] {
    display: flex;
    flex-direction: column;
    justify-content: center;
    min-height: 44px;
    line-height: 1.25;
    cursor: grab;
    pointer-events: auto;
  }

  [data-part='guest'] strong {
    font-size: 0.875rem;
    font-weight: 600;
  }

  [data-part='guest'] span {
    font-size: 0.75rem;
  }

  [data-part='on'] [data-part='guest'] {
    flex: 1 0 auto;
    padding: 20% 10%;
    border-radius: 999px;
    background: var(--strong);
    color: var(--on-strong);
    text-align: center;
  }

  [data-part='side'] {
    flex: 1 1 15rem;
    max-width: 34rem;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 1rem;
  }

  [data-part='wait'] {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto 1fr;
    min-height: 8rem;
    pointer-events: none;
  }

  [data-part='floor'] {
    grid-area: 1 / 1 / 3 / 2;
    border: 2px dashed var(--edge);
    border-radius: 1.25rem;
    pointer-events: auto;
  }

  [data-part='label'] {
    grid-area: 1 / 1;
    padding: 0.75rem 1rem 0;
    color: var(--quiet);
    font-size: 0.875rem;
    pointer-events: none;
  }

  [data-part='list'] {
    display: flex;
    flex-wrap: wrap;
    align-content: flex-start;
    gap: 0.5rem;
    padding: 0.75rem 1rem 1rem;
    pointer-events: none;
  }

  [data-part='wait'] [data-part='list'] {
    grid-area: 2 / 1;
  }

  [data-part='list'] [data-part='guest'] {
    max-width: 100%;
    padding: 0.375rem 1rem;
    border: 2px solid var(--ink);
    border-radius: 1.5rem;
    background: var(--card);
    color: var(--ink);
  }

  [data-part='list'] [data-part='guest'] span {
    color: var(--quiet);
  }

  [data-part='guest']:focus-visible,
  [data-part='chair']:focus-visible,
  [data-part='floor']:focus-visible {
    outline: 3px solid var(--ink);
    outline-offset: 2px;
  }
</style>