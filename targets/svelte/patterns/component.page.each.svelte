«show says as about»
<script lang="ts">
  «brought»
  «each x in pieces»
  import «safe pascal x.called» from './«safe pascal x.called».svelte'
  «end»
  «each e in opened»
  import «pascal e.called» from './«pascal e.called».svelte'
  «end»
  «each e in edits»
  import «safe pascal e.called» from './«safe pascal e.called».svelte'
  «end»
  import Nowhere from './Nowhere.svelte'

  let { which }: { which: string } = $props()
  const «safe camel thing» = $derived($«show all as list».find((x) => «bring "isAt" from "pages"»(«bring camel called from "addresses"», x, which)))
  «if seam»
  «if seam.finds»
  const theOne = «bring "pageOf" from "given"»(«show all as list»)
  $effect.pre(() => theOne.look(which))
  $effect.pre(() => () => theOne.leave())
  «end»
  «end»
  let was: { id: number; name: string } | undefined
  let going = $state(false) // whoever removed it is on the way to another page
  $effect.pre(() => {
    «if logic.sees»
    if (!«safe camel thing» && $«show all as whole».some((x) => x.id === was?.id)) was = undefined // it is there, and no longer for them: nothing more is said about it
    «end»
    if («safe camel thing») was = { id: «safe camel thing».id, name: «show calling» }
    else going = «bring "leaves" from "pages"»(«show all as whole», was && !$«show all as whole».some((x) => x.id === was!.id) ? was.id : undefined, was?.name ?? '', '«attr back.at»')
  })
</script>

<svelte:head>
  {#if «safe camel thing»}<title>{«show calling»}«if page.title» – «html page.title»«end»</title>{/if}
</svelte:head>
{#if «safe camel thing»}
<h1 id="«show row»" {@attach «bring "whenLost" from "pages"»}>{«show calling»}«each m in marks»«show m as mark»«end»</h1>
«if facts»
<dl>
  «each c in facts»
  <div><dt>«html c.label»</dt> <dd>«show c as linked»</dd></div>
  «end»
</dl>
«end»
«if controls»
<p class="controls">
  «each c in controls»
  «if c.only»{#if $«show c.only as list».some((x) => x.id === «safe camel thing».id)}«end»«show c as control»«if c.only»{/if}«end»
  «end»
</p>
«end»
«each e in edits»
«if e.only»{#if $«show e.only as list».some((x) => x.id === «safe camel thing».id)}«end»<«safe pascal e.called» id={«safe camel thing».id} />«if e.only»{/if}«end»
«end»
«each p in parts»
«show p as part»
«end»
{:else if !going«if seam» && $«bring "known" from "given"»«end»}
<Nowhere title="There is no «html thing» {which}." to="«attr back.at»" name="«attr back.name»" app="«attr page.title»" />
{/if}
