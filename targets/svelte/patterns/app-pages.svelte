<script lang="ts">
  «brought»
  import './logic/index'
  import './layout.css'
  import './page.css'
  import './edit.css'
  import './pages.css'
  import { «if page.header»«if page.header.stays»keepClear, «end»«end»keepPlace«if page.refuses», why«end» } from './page'
  «each p in page.pages»
  import «safe pascal p.called» from './«safe pascal p.called».svelte'
  «end»
  import Nowhere from './Nowhere.svelte'
  «if page.confirms»
  import Ask from './Ask.svelte'
  «end»
  «if page.signs»
  import Signing from './Signing.svelte'
  «end»
  «if page.shut»
  import { signing } from './logic/index'
  «end»
  «if page.places»

  // On a page, things are kept in the browser. Connect something else here to keep them elsewhere.
  «each p in page.places»
  «bring "connect" from "given"»('«p»', «bring "browser" from "store"»('«p»'))
  «end»
  «end»
  «if page.asks»

  // Say here what answers each of these, or nothing will:
  «each a in page.asks»
  //   answers('«a.by»', async («safe camel a.thing») => …)
  «end»
  «end»
  «if page.clock»

  $effect(«bring "startClock" from "given"»)
  «end»

  $effect(() => «bring "starts" from "pages"»(«bring "PAGES" from "addresses"», «bring camel page.start.called from "addresses"»))
  $effect(() => { void $«bring "here" from "pages"»; «bring "change" from "given"»(() => {}); «bring "arrived" from "pages"»() }) // what was refused before is no longer said
</script>

«if page.head»
«show page.head as heads»

«end»
«if page.says»
«show page.says as about»
«end»
«if page.signs»
<Signing«if page.wayin» way={«if page.shut»!$signing?.in«else»false«end»}«end» />
«end»
«if page.shut»
{#if $signing?.in}
«end»
«if page.header»
«show page.header as header»
«end»
<p role="status">{$«bring "told" from "pages"»}</p>
{#key $here.path}
<main {@attach keepPlace}>
  {#if !$here.page}
  <Nowhere title="There is nothing at this address." to="/" name="«attr page.home»" app="«attr page.title»" />
  «each p in page.pages»
  {:else if $here.page === «bring camel p.called from "addresses"»}
  <«safe pascal p.called»«if p.by» which={$here.which ?? ''}«end» />
  «end»
  {/if}
  «if page.refuses»
  <p role="alert" {@attach why}></p>
  «end»
</main>
{/key}
«if page.shut»
{/if}
«end»
«if page.confirms»
<Ask />
«end»
«if logic.sees»
<!-- This shows only what whoever is signed in may see, and protects nothing: all of it is in this browser, and whoever sits there can look. Only a server can keep it from them. -->
«end»
