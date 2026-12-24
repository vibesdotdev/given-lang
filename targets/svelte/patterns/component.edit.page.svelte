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
  const about = untrack(() => id) // it is about the same one for as long as it is there
  let typed = $state(kept.at(about))
  $effect(() => kept.note(about, $state.snapshot(typed)))
  const now = $derived($«show all as list».find((x) => x.id === id))
  function save(event: SubmitEvent) {
    event.preventDefault()
    if («bring "change" from "given"»(() => «show all as list».set((x) => x.id === id, { ...typed«each f in fields»«show f as counted»«end» }))) end()
  }
  // What was refused is no longer said. And when another address came of it, this is gone before it could note that nothing is typed.
  const end = () => { «bring "change" from "given"»(() => {}); typed = {}; kept.note(about, {}) }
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
