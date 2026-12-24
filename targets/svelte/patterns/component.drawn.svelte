«show says as about»
<script lang="ts">
  «brought»
  import './parts/parts.css'
  «if list»
  import { hands } from './parts/hands'
  «end»
  import Drawing from './parts/«safe pascal part».svelte'
  «if of»

  let { of }: { of: number } = $props()
  «end»
</script>

<!-- What is drawn is in parts/«safe pascal part».svelte. It gets only what is said here, and can only ask for what is said here. -->
<section«show below» «if list»aria-labelledby="«id»"«else»aria-label="«attr label»"«end» data-given-part="«attr part»"«if puts» data-given-puts=""«end»«if list» {@attach hands({
  puts: [«each f in puts»'«camel f.name»'«between», «end»], adds: [«each f in adds»'«camel f.name»'«between», «end»],
  put: «if puts»(id, to) => «bring "change" from "given"»(() => «show all as whole».set((other) => other.id === id, to))«else»() => undefined«end»,
  add: «if adds»(to) => «bring "change" from "given"»(() => «show all as whole».add(to))«else»() => undefined«end»,
})}«end»>
  «if list»
  <h«level» id="«id»">«html label»</h«level»>
  «end»
  <div data-given-drawing>
    <Drawing
      «if list»
      «camel list.name»={$«show list as list»«if of».filter((x) => x.«camel of.by» === of)«end»«if order»«show order as sorted»«end».map((«safe camel thing») => ({ id: «safe camel thing».id, «each c in columns»«show c as handed»«between», «end» }))}
      «end»
      «each g in gives»
      «camel g.name»={«show g as given»}
      «end»
      «if places»
      places={{ «each p in places»«camel p.field.name»: «show p as placed»«between», «end» }}
      «end»
    />
  </div>
</section>
