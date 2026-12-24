«show says as about»
<script lang="ts">
  «brought»
  «each c in controls»
  «if c.kind is "edit"»
  import «pascal c.called» from './«pascal c.called».svelte'
  «end»
  «end»
</script>

<section«show below» aria-labelledby="«id»">
  <h«level» id="«id»">«html label»</h«level»>
  <ul role="list">
    {#each $«show list as list»«if order»«show order as sorted»«end» as «safe camel thing» («safe camel thing».id)}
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
    <li>«html page.words.nothing»</li>
    {/each}
  </ul>
</section>
