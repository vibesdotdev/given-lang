<script lang="ts">
  import { browser, connect, customers, refusal } from './logic/index'
  import { waitingRepairs, repairsInProgress, repairsToCollect } from './logic/index'
  import { startRepair, finishRepair, collectedRepair } from './logic/index'
  import AddRepair from './AddRepair.svelte'

  connect('db', browser('db'))
  const whose = (id: number) => $customers.find((c) => c.id === id)?.name
  const lanes = $derived([
    { name: 'To do', repairs: $waitingRepairs, press: startRepair },
    { name: 'On the stand', repairs: $repairsInProgress, press: finishRepair },
    { name: 'Ready', repairs: $repairsToCollect, press: collectedRepair },
  ])
</script>

<main>
  <h1>Spoke &amp; Wheel</h1>
  <AddRepair />
  <p role="alert">{$refusal}</p>
  <div class="wall">
    {#each lanes as { name, repairs, press }}
      <section>
        <h2>{name} <b>{repairs.length}</b></h2>
        {#each repairs as repair (repair.id)}
          <article>
            <h3>{repair.bike}</h3>
            <p>{repair.problem}</p>
            <footer>{whose(repair.customer)} <button onclick={() => press(repair.id)}>{press.label}</button></footer>
          </article>
        {/each}
      </section>
    {/each}
  </div>
</main>

<style>
  :global(body) { margin: 0; color: #f4f1e8; font: 1rem/1.5 system-ui, sans-serif; background: #22343c radial-gradient(#16242a 2px, transparent 2.5px) 0 0 / 22px 22px; }
  main { max-width: 72rem; margin: auto; padding: 1.75rem; }
  h1 { margin: 0 0 1.25rem; font-size: 2.25rem; line-height: 1.1; letter-spacing: -.03em; }
  main :global(form) { display: flex; flex-wrap: wrap; gap: .75rem; align-items: end; padding: 1rem; background: #16242a; }
  main :global(label) { flex: 1 1 9rem; display: grid; font-size: .875rem; }
  main :global(:is(input, select, button)) { box-sizing: border-box; width: 100%; min-height: 2.5rem; padding: .25rem .75rem; border: 1px solid #7f959e; font: inherit; }
  main :global(button) { width: auto; border: 0; background: #ffc53d; color: #1d1a10; font-weight: 650; cursor: pointer; }
  [role='alert'] { position: sticky; top: .5rem; z-index: 1; margin: 1rem 0; padding: .75rem 1rem; background: #ffd9cf; color: #6b1404; }
  [role='alert']:empty { visibility: hidden; padding: 0; }
  .wall { display: grid; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); gap: 1.5rem 2rem; margin-top: 1.75rem; }
  h2 { display: flex; justify-content: space-between; margin: 0 0 1rem; font-size: 1.125rem; }
  article { position: relative; margin-bottom: 1.25rem; padding: 2rem 1rem 1rem; background: #fbf5e4; color: #2a2415; box-shadow: 0 6px 14px #0006; }
  article:nth-of-type(odd) { rotate: -.8deg; }
  article::before { content: ''; position: absolute; top: .625rem; left: calc(50% - .4rem); width: .8rem; height: .8rem; border-radius: 50%; background: #22343c; }
  h3 { margin: 0; font-size: 1.25rem; line-height: 1.2; }
  article p { margin: .25rem 0 1rem; }
  article footer { display: flex; align-items: center; justify-content: space-between; padding-top: .75rem; border-top: 2px dashed #c9bb96; }
</style>
