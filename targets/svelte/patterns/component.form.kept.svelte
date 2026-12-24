«show says as about»
<script lang="ts" module>
  «brought»

  const blank = () => ({ «each f in fields»«camel f.name»: «show f as blank»«between», «end» })
  const kept = «bring "keeps" from "kept"»(blank«if of», (id) => !!«show of.list as list».get(id)«end»)
</script>
<script lang="ts">
  «if of»
  import { untrack } from 'svelte'

  let { of }: { of: number } = $props()
  let values = $state(untrack(() => kept.at(of)))
  $effect(() => kept.note(of, $state.snapshot(values)))
  «else»
  let values = $state(kept.at(0))
  $effect(() => kept.note(0, $state.snapshot(values)))
  «end»
  «if behind»
  let open = $state(false)
  let dialog: HTMLDialogElement | undefined = $state()
  const nothing = () => «bring "change" from "given"»(() => {}) // so that what was refused is no longer said
  // The browser says that it closed a moment later, when it may be open again.
  const start = () => { nothing(); if (dialog && !dialog.open) dialog.showModal(); open = true }
  const end = () => { if (!dialog?.open) { nothing(); open = false } }
  «end»
  function add(event: SubmitEvent) {
    event.preventDefault()
    if (!«bring "change" from "given"»(() => «show all as list».add({ ...values«if of», «camel of.by»: of«end» }))) return
    values = blank()
    «if behind»
    dialog?.close()
    «end»
  }
</script>

«if behind»
<p«show below»><button aria-haspopup="dialog" onclick={start}>«html behind»</button></p>
{#if open}
  <dialog bind:this={dialog} aria-labelledby="«id»_form" onclose={end} {@attach «bring "shows" from "kept"»}>
    <p id="«id»_form">«html behind»</p>
    <form onsubmit={add}>
      «each f in fields»
      «show f as field»
      «end»
      «if page.refuses»
      <p role="alert" {@attach «bring "why" from "page"»}></p>
      «end»
      <button>«html label»</button>
      <button type="button" onclick={() => { values = blank(); dialog?.close() }}>Cancel</button>
    </form>
  </dialog>
{/if}
«else»
<form«show below» aria-label="«attr label»" onsubmit={add}>
  «each f in fields»
  «show f as field»
  «end»
  <button>«html label»</button>
</form>
«end»
