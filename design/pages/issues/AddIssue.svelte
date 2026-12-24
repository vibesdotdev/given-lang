<!-- Show a form to add an issue with title and person. Put the form to add an issue behind a "New issue" button. -->
<script lang="ts" module>
  import { unsaved } from './pages'
  const blank = () => ({ title: '', person: undefined as number | undefined })
  let values = $state(blank())
  unsaved(() => !!values.title || values.person !== undefined)
</script>
<script lang="ts">
  import { change } from './logic/given'
  import { issues } from './logic/things/issue'
  import { people } from './logic/things/person'
  import { why } from './page'
  import { shows } from './ask'

  let open = $state(0) // how often it was, and 0 while it is closed
  let dialog: HTMLDialogElement | undefined = $state()
  const nothing = () => change(() => {})
  function add(event: SubmitEvent) {
    event.preventDefault()
    if (change(() => issues.add({ ...values }))) { values = blank(); dialog?.close() }
  }
</script>

<p><button aria-haspopup="dialog" onclick={() => { nothing(); open++ }}>New issue</button></p>
{#key open}{#if open}
  <dialog bind:this={dialog} aria-labelledby="add-issue" onclose={() => { if (dialog?.open) return; nothing(); open = 0 }} {@attach shows}>
    <p id="add-issue">New issue</p>
    <form onsubmit={add}>
      <label>Title <input bind:value={values.title} /></label>
      <label>Person <select bind:value={values.person} required><option value={undefined}>Choose one</option>{#each $people as x (x.id)}<option value={x.id}>{x.name}</option>{/each}</select></label>
      <p role="alert" {@attach why}></p>
      <button>Add issue</button>
      <button type="button" onclick={() => { values = blank(); dialog?.close() }}>Cancel</button>
    </form>
  </dialog>
{/if}{/key}
