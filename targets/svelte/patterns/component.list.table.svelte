«show says as about»
<script lang="ts">
  «brought»
  «each c in controls»
  «if c.kind is "edit"»
  import «safe pascal c.called» from './«safe pascal c.called».svelte'
  «end»
  «end»
  «if of»

  let { of }: { of: number } = $props()
  «end»
  «if find»
  «show find as finding»
  «end»
</script>

<section class="wide«if below» below«end»" aria-labelledby="«id»">
  <h«level» id="«id»">«html label»</h«level»>
  «if find»
  «show find as finder»
  «end»
  <!-- Where it is narrow, these are not drawn as a table, and then only their roles still say that it is one. -->
  <!-- svelte-ignore a11y_no_redundant_roles -->
  <table role="table" aria-labelledby="«id»">
    <thead role="rowgroup">
      <tr role="row">
        «if first»
        <th role="columnheader">«html first.label»</th>
        «end»
        «each c in rest»
        <th role="columnheader"«show c as side»>«html c.label»</th>
        «end»
        «if controls»
        <th role="columnheader"><span class="heard">«html page.words.actions»</span></th>
        «end»
      </tr>
    </thead>
    <tbody role="rowgroup">
      {#each «if find»«show find as found»«else»$«show list as list»«if of».filter((x) => x.«camel of.by» === of)«end»«if order»«show order as sorted»«end»«end» as «safe camel thing» («safe camel thing».id)}
      <tr role="row"«if not first» id="«show row»"«end»>
        «if first»
        <th role="rowheader" scope="row" id="«show row»">«if to»<a href={«bring "addressOf" from "pages"»(«bring camel to.called from "addresses"», «safe camel thing»)}>«show first as naming»</a>«else»«show first as cell»«end»«each m in marks»«show m as mark»«end»</th>
        «end»
        «each c in rest»
        <td role="cell"«show c as side»><span class="label">«html c.label»</span> <span>«show c as linked»</span>«if c.starts»«each m in marks»«show m as mark»«end»«end»</td>
        «end»
        «if controls»
        <td role="cell" class="does">
          «each c in controls»
          «if c.only»{#if $«show c.only as list».some((x) => x.id === «safe camel thing».id)}«end»«show c as control»«if c.only»{/if}«end»
          «end»
        </td>
        «end»
      </tr>
      {:else}
      <tr role="row"><td role="cell" class="nothing" colspan="99">«if find»«show find as nothing»«else»«html page.words.nothing»«end»</td></tr>
      {/each}
    </tbody>
  </table>
  «if find»
  «show find as further»
  «end»
</section>

<style>
  @layer given {
    table { width: 100%; border-collapse: collapse; }
    /* Not every table has all of these. */
    table :global {
      th, td { padding: calc(.625rem * var(--space, 1)) .75rem; border-bottom: 1px solid var(--line); text-align: left; vertical-align: middle; }
      :is(th, td):first-child { padding-left: 0; }
      :is(th, td):last-child { padding-right: 0; }
      thead th { padding-block: .375rem; color: var(--quiet); font-size: .8125rem; font-weight: 600; vertical-align: bottom; }
      thead th { overflow-wrap: break-word; }
      tbody th { font-family: var(--heading-type, inherit); font-weight: 600; }
      .amount { text-align: right; font-variant-numeric: tabular-nums; }
      .does { text-align: right; }
      .does button { white-space: nowrap; }
      .does > :not(dialog) { margin: .125rem 0 .125rem .5rem; }
      td > span:empty::before { content: '—'; color: var(--quiet); }
      .label { display: none; }
      .nothing { border-top: 1px solid var(--line); color: var(--quiet); }
      .heard { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    }
    table:has(:global(.nothing)) thead { display: none; }

    /* Too narrow for its columns: each line is by itself, and says what its values are. */
    @container (max-width: calc(«room» * .55em)) {
      thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
      table, tbody { display: block; }
      tbody { border-top: 1px solid var(--line); }
      table :global {
        tbody tr { display: grid; grid-template-columns: minmax(0, 1fr) fit-content(45%); gap: 0 1rem; padding: calc(.625rem * var(--space, 1)) 0; border-bottom: 1px solid var(--line); }
        tbody :is(th, td, .amount) { display: block; grid-column: 1; padding: 0; border: 0; text-align: left; }
        .label { display: inline; margin-right: .125rem; color: var(--quiet); }
        /* Beside the rest while there is room, as in a list. */
        tbody .does { grid-column: 2; grid-row: 1 / span 20; align-self: center; display: flex; flex-direction: column; align-items: stretch; gap: .5rem; }
        tbody .does:has(> label) { grid-column: 1 / -1; grid-row: auto; flex-flow: row wrap; align-items: center; padding-top: .375rem; }
        .does > :not(dialog) { margin: 0; }
        .does button { white-space: normal; }
      }
    }
  }
</style>
