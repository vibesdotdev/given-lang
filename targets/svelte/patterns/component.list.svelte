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

<section«show below» aria-labelledby="«id»">
  <h«level» id="«id»">«html label»</h«level»>
  «if find»
  «show find as finder»
  «end»
  <ul role="list">
    {#each «if find»«show find as found»«else»$«show list as list»«if of».filter((x) => x.«camel of.by» === of)«end»«if order»«show order as sorted»«end»«end» as «safe camel thing» («safe camel thing».id)}
    <li>
      «if first»
      <span id="«show row»">«if to»<a href={«bring "addressOf" from "pages"»(«bring camel to.called from "addresses"», «safe camel thing»)}>«show first as naming»</a>«else»«show first as cell»«end»«each m in marks»«show m as mark»«end»</span>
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
