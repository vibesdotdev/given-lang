«show says as about»
<script lang="ts">
  «brought»
</script>

<section«show below» aria-labelledby="«id»">
  <h«level» id="«id»">«html label»</h«level»>
  <ul role="list" class="cards">
    {#each $«show list as list»«if order»«show order as sorted»«end» as «safe camel thing» («safe camel thing».id)}
    <li>
      «if first»
      <strong id="«show row»">«show first as cell»</strong>
      «end»
      <dl«if not first» id="«show row»"«end»>
        «each c in rest»
        <div><dt>«html c.label»</dt> <dd>«show c as cell»</dd></div>
        «end»
      </dl>
      «if controls»
      <footer>
        «each c in controls»
        «if c.only»{#if $«show c.only as list».some((x) => x.id === «safe camel thing».id)}«end»«show c as control»«if c.only»{/if}«end»
        «end»
      </footer>
      «end»
    </li>
    {:else}
    <li class="nothing">«html page.words.nothing»</li>
    {/each}
  </ul>
</section>

<style>
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr)); gap: 1rem; border: 0; }
  li { flex-direction: column; align-items: stretch; gap: .75rem; padding: 1rem; border: 1px solid var(--line); border-top: .375rem solid var(--strong); border-radius: .75rem; box-shadow: 0 1px 4px rgb(0 0 0 / .12); }
  strong { font-size: 1.125rem; line-height: 1.3; }
  dl { flex: 1; flex-direction: column; gap: .5rem; }
  dl > div { flex-direction: column; gap: 0; }
  dt { font-size: .8125rem; }
  footer { display: flex; flex-wrap: wrap; gap: .5rem; }
  footer :global(button) { flex: 1; }
  .nothing { border-style: dashed; box-shadow: none; }
</style>
