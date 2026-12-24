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
  <ul role="list" class="cards">
    {#each «if find»«show find as found»«else»$«show list as list»«if of».filter((x) => x.«camel of.by» === of)«end»«if order»«show order as sorted»«end»«end» as «safe camel thing» («safe camel thing».id)}
    <li>
      «if first»
      <strong id="«show row»">«if to»<a href={«bring "addressOf" from "pages"»(«bring camel to.called from "addresses"», «safe camel thing»)}>«show first as naming»</a>«else»«show first as cell»«end»«each m in marks»«show m as mark»«end»</strong>
      «end»
      «if not first»
      «each m in marks»
      «show m as mark»
      «end»
      «end»
      «if rest»
      <dl«if not first» id="«show row»"«end»>
        «each c in rest»
        <div><dt>«html c.label»</dt> <dd>«show c as linked»</dd></div>
        «end»
      </dl>
      «end»
      «if controls»
      <div class="does">
        «each c in controls»
        «if c.only»{#if $«show c.only as list».some((x) => x.id === «safe camel thing».id)}«end»«show c as control»«if c.only»{/if}«end»
        «end»
      </div>
      «end»
    </li>
    {:else}
    <li class="nothing">«if find»«show find as nothing»«else»«html page.words.nothing»«end»</li>
    {/each}
  </ul>
  «if find»
  «show find as further»
  «end»
</section>

<style>
  @layer given {
    .cards { margin-top: 1rem; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr)); gap: calc(1rem * var(--space, 1)); border: 0; }
    /* Not every card has all of these. */
    .cards :global {
      > li { display: flex; flex-direction: column; align-items: stretch; gap: .75rem; padding: calc(1.125rem * var(--space, 1)) calc(1.25rem * var(--space, 1)); border: 1px solid var(--card-line, var(--line)); box-shadow: var(--shadow, none); border-radius: calc(var(--corner) * 1.5); background: var(--card); }
      > li > strong { font-family: var(--heading-type, inherit); font-size: 1.125rem; line-height: 1.3; }
      dl { flex: 1; display: grid; align-content: start; gap: .5rem; }
      dl > div { display: block; }
      dt { font-size: .8125rem; line-height: 1.4; }
      .does { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; margin-top: auto; padding-top: .25rem; }
      .does > button { flex: 1 1 auto; }
      /* On a phone, what it is goes beside what it says. */
      @container (max-width: 30rem) { > li { gap: .5rem; } dl { display: flex; gap: 0 1rem; } dl > div { display: flex; } dt { font-size: inherit; line-height: inherit; } }
      > .nothing { grid-column: 1 / -1; border-style: dashed; background: none; }
    }
  }
</style>
