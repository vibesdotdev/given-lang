«show says as about»
<script lang="ts">
  «brought»
  import './edit.css'
  import { opens } from './edit'
  import { why } from './page'

  let { id, by }: { id: number; by: string } = $props()
  let open = $state(0) // how often it was, and 0 while it is closed
  /** Only what someone typed. The other boxes follow what is so, and saving leaves them alone. */
  let typed: { «each f in fields»«camel f.name»?: «show f as kept»«between»; «end» } = $state({})
  let dialog: HTMLDialogElement | undefined = $state()
  const now = $derived($«show all as list».find((x) => x.id === id))
  const nothing = () => «bring "change" from "given"»(() => {}) // so that what was refused is no longer said
  const start = () => { nothing(); typed = {}; open++ }
  /** A browser says that it closed a moment after it did. Someone quick has it open again by then. */
  const end = () => { if (dialog?.open) return; nothing(); typed = {}; open = 0 }
  «if seam»async «end»function save(event: SubmitEvent) {
    event.preventDefault()
    if («if seam»await «end»«bring "change" from "given"»(() => «show all as whole».set((x) => x.id === id, { ...typed«each f in fields»«show f as counted»«end» }))) dialog?.close()
  }
</script>

<button aria-haspopup="dialog" aria-describedby={by} onclick={start}>«html label»</button>
{#key open}{#if open && now}
  <dialog bind:this={dialog} aria-labelledby="{by}_form" onclose={end} {@attach opens(() => Object.keys(typed).length > 0)}>
    <p id="{by}_form">Change «if named»{now.«camel named» || '«thing» ' + id}«else»«thing» {id}«end»</p>
    <form onsubmit={save}>
      «each f in fields»
      «show f as box»
      «end»
      <p role="alert" {@attach why}></p>
      <button>Save</button>
      <button type="button" onclick={() => dialog?.close()}>Cancel</button>
    </form>
  </dialog>
{/if}{/key}
