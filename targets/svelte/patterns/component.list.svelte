«show says as about»
<script lang="ts">
  «brought»
  «each c in controls»
  «if c.kind is "edit"»
  import «pascal c.called» from './«pascal c.called».svelte'
  «end»
  «end»
  «if find»
  «show find as finding»
  «end»
</script>

<section«show below» aria-labelledby="«id»">
  <h«level» id="«id»">«html label»</h«level»>
  «if find»
  «show find as finder»
  «end»
  <ul role="list">
    {#each «if find»«show find as found»«else»$«show list as list»«if order»«show order as sorted»«end»«end» as «safe camel thing» («safe camel thing».id)}
    <li>
      «if first»
      <span id="«show row»">«show first as cell»</span>
      «end»
      «if rest»
      <dl«if not first» id="«show row»"«end»>
        «each c in rest»
        <div><dt>«html c.label»</dt> <dd>«show c as cell»</dd></div>
        «end»
      </dl>
      «end»
      «each c in controls»
      «if c.only»{#if $«show c.only as list».some((x) => x.id === «safe camel thing».id)}«end»«show c as control»«if c.only»{/if}«end»
      «end»
    </li>
    {:else}
    <li>«if find»«show find as nothing»«else»«html page.words.nothing»«end»</li>
    {/each}
  </ul>
  «if find»
  «show find as further»
  «end»
</section>
