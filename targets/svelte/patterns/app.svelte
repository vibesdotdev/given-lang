<script lang="ts">
  «brought»
  import './logic/index'
  import './layout.css'
  import './page.css'
  import { «if page.header»«if page.header.stays»keepClear, «end»«end»keepPlace«if page.refuses», why«end» } from './page'
  «each x in page.pieces»
  import «safe pascal x.called» from './«safe pascal x.called».svelte'
  «end»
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
</script>

«if page.head»
«show page.head as head»

«end»
«if logic.sees»
<!-- This shows only what whoever is signed in may see, and protects nothing: all of it is in this browser, and whoever sits there can look. Only a server can keep it from them. -->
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
<main {@attach keepPlace}>
  «if not page.header»
  «show title»
  «end»
  «each p in page.parts»
  «show p as part»
  «end»
  «if page.refuses»
  <p role="alert" {@attach why}></p>
  «end»
</main>
«if page.shut»
{/if}
«end»
«if page.confirms»
<Ask />
«end»
