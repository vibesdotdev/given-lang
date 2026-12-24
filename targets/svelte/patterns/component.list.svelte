«show says as about»
<script lang="ts">
  «brought»
</script>

<section«show below» aria-labelledby="«id»">
  <h«level» id="«id»">«heading list.name»</h«level»>
  <ul role="list">
    {#each $«show list as list»«if order»«show order as sorted»«end» as «camel thing» («camel thing».id)}
    <li>
      «if first»
      <span id="«show row»">«show first as cell»</span>
      «end»
      «if rest»
      <dl«if not first» id="«show row»"«end»>
        «each c in rest»
        <div><dt>«heading c.name»</dt> <dd>«show c as cell»</dd></div>
        «end»
      </dl>
      «end»
      «each c in controls»
      «if c.only»{#if $«show c.only as list».some((x) => x.id === «camel thing».id)}«end»«show c as control»«if c.only»{/if}«end»
      «end»
    </li>
    {:else}
    <li>Nothing here.</li>
    {/each}
  </ul>
</section>
