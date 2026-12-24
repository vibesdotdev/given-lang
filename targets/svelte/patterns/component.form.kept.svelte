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
  let open = $state(0) // which time it is, or 0 when it is closed
  let dialog: HTMLDialogElement | undefined = $state()
  const nothing = () => «bring "change" from "given"»(() => {}) // so that what was refused is no longer said
  const start = () => { nothing(); open++ }
  // The browser says that a dialog closed a moment after it did. By then it may be open again, as a new one.
  const end = () => { if (dialog?.open) return; nothing(); open = 0 }
  «end»
  «if seam»async «end»function add(event: SubmitEvent) {
    event.preventDefault()
    if (!«if seam»(await «end»«bring "change" from "given"»(() => «show all as whole».add({ ...values«if of», «camel of.by»: of«end» }))«if seam»)«end») return
    values = blank()
    «if behind»
    dialog?.close()
    «end»
  }
</script>

«if behind»
<p«show below»><button aria-haspopup="dialog" onclick={start}>«html behind»</button></p>
{#key open}{#if open}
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
{/if}{/key}
«else»
<form«show below» «if titled»aria-labelledby="«id»"«else»aria-label="«attr label»"«end» onsubmit={add}>
  «if titled»
  <h«level» id="«id»">«html titled»</h«level»>
  «end»
  «each f in fields»
  «show f as field»
  «end»
  <button>«html label»</button>
</form>
«end»
