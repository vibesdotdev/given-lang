<!--
  «comment said»
  This draws it with plain boxes. Change anything you like, as long as all of it stays there: "given make" says what is missing.
  «if list»

  It gets
    «camel list.name»«each c in columns»
      .«camel c.name»«end»
  «end»
  «each g in gives»
    «camel g.name»
  «end»
  «each p in places»
    places.«camel p.field.name», every place that there is
  «end»
  «if list»

  {@attach thing(it)} goes on the element that is that one«if puts». Then it can be picked up«end».
  «end»
  «each f in puts»
  {@attach place({ «camel f.name»: spot })} goes on the element that is that place, and says so in words. What is held is put there.
  «end»
  «each f in adds»
  {@attach place({ «camel f.name»: spot })} goes on the element that is that place, and says so in words. Pressing it adds one there.
  «end»
-->
<script lang="ts">
  «if list»
  import { «if places»place, «else if days»place, «end»thing } from './hands'

  type It = { id: number«each c in columns»«if c.kind is "id"»«else»; «show c as handed-type»«end»«end» }
  «end»
  let { «if list»«camel list.name»«if gives», «end»«end»«each g in gives»«camel g.name»«between», «end»«if places», places«end» }: { «if list»«camel list.name»: It[]«if gives»; «end»«end»«each g in gives»«show g as given-type»«between»; «end»«if places»; places: { «each p in places»«camel p.field.name»: («show p.field as place-type»)[]«between»; «end» }«end» } = $props()
  «each f in days»

  // All days of the last month that has one.
  const month = $derived(«camel list.name».map((it) => it.«camel f.name» ?? '').toSorted().at(-1)?.slice(0, 7) || '2026-01')
  const leap = $derived(Number(month.slice(0, 4)) % 4 === 0 && (Number(month.slice(0, 4)) % 100 !== 0 || Number(month.slice(0, 4)) % 400 === 0))
  const many = $derived([31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31].at(Number(month.slice(5)) - 1))
  const days = $derived(Array.from({ length: many ?? 31 }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`))
  «end»
</script>
«if list»

{#snippet one(it: It)}
  <div class="thing" {@attach thing(it)}>
    «each c in columns»
    <span>«show c as told-cell»</span>
    «end»
  </div>
{/snippet}
«end»
«each g in gives»

<p>«html g.label»: <b>«if g.number»{«camel g.name»}«else»«show g.field as told-given»«end»</b></p>
«end»
«if list»

<div class="boxes">
  «if boxes»
  «each b in boxes»
  {#each «show b as spots» as spot («show b as spot-key»)}
  <div class="box">
    <button type="button" {@attach place({ «camel b.name»: spot })}>«show b as told-spot»</button>
    {#each «camel list.name».filter((it) => «show b as at-spot») as it (it.id)}{@render one(it)}{/each}
  </div>
  {/each}
  <div class="box">
    {#each «camel list.name».filter((it) => «show b as off-spot») as it (it.id)}{@render one(it)}{/each}
  </div>
  «end»
  «else»
  {#each «camel list.name» as it (it.id)}{@render one(it)}{/each}
  «end»
  «each b in more»
  {#each «show b as spots» as spot («show b as spot-key»)}
  <button type="button" {@attach place({ «camel b.name»: spot })}>«show b as told-spot»</button>
  {/each}
  «end»
</div>

<style>
  .boxes { display: flex; flex-wrap: wrap; gap: 0.75rem; }
  .box { flex: 1 1 9rem; min-width: 0; display: grid; align-content: start; gap: 0.5rem; padding: 0.5rem; border: 1px solid var(--line, gray); }
  .box:empty { display: none; }
  button { min-width: 0; min-height: 2.75rem; padding: 0.25rem 0.5rem; border: 1px dashed var(--edge, gray); background: none; overflow-wrap: anywhere; }
  .thing { display: flex; flex-wrap: wrap; gap: 0 0.75rem; min-width: 2.75rem; min-height: 2.75rem; align-items: center; padding: 0.25rem 0.5rem; border: 1px solid var(--edge, gray); background: var(--paper, white); color: var(--ink, black); }
  .thing span { min-width: 0; overflow-wrap: anywhere; }
</style>
«end»
