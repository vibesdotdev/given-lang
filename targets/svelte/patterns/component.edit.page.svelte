«show says as about»
<script lang="ts" module>
  «brought»

  /** Only what someone typed. The other boxes follow what is so, and saving leaves them alone. */
  type Typed = { «each f in fields»«camel f.name»?: «show f as kept»«between»; «end» }
  const kept = «bring "keeps" from "kept"»((): Typed => ({}), (id) => !!«show all as list».get(id))
</script>
<script lang="ts">
  import { untrack } from 'svelte'

  let { id }: { id: number } = $props()
  let typed = $state(untrack(() => kept.at(id)))
  $effect(() => kept.note(id, $state.snapshot(typed)))
  const now = $derived($«show all as list».find((x) => x.id === id))
  «if seam»async «end»function save(event: SubmitEvent) {
    event.preventDefault()
    if («if seam»await «end»«bring "change" from "given"»(() => «show all as whole».set((x) => x.id === id, { ...typed«each f in fields»«show f as counted»«end» }))) typed = {}
  }
  const end = () => { «bring "change" from "given"»(() => {}); typed = {} } // so that what was refused is no longer said
</script>

{#if now}
<form aria-label="«attr label» «attr thing»" onsubmit={save}>
  «each f in fields»
  «show f as box»
  «end»
  <button>Save</button>
  <button type="button" onclick={end}>Cancel</button>
</form>
{/if}
