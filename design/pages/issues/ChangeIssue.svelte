<!-- Show a form to change an issue with title and due. -->
<script lang="ts" module>
  import { unsaved } from './pages'
  // What was typed for each stays when its page is left, until it is saved or let go of.
  const typed: Record<number, { title?: string; due?: string }> = $state({})
  unsaved(() => Object.values(typed).some((x) => Object.keys(x).length > 0))
</script>
<script lang="ts">
  import { change } from './logic/given'
  import { issues } from './logic/things/issue'

  let { id }: { id: number } = $props()
  const now = $derived($issues.find((x) => x.id === id))
  const mine = $derived(typed[id] ?? {})
  function save(event: SubmitEvent) {
    event.preventDefault()
    if (change(() => issues.set((x) => x.id === id, { ...mine }))) delete typed[id]
  }
  const end = () => { change(() => {}); delete typed[id] }
</script>

{#if now}
<form aria-label="Change issue" onsubmit={save}>
  <label>Title <input value={mine.title ?? now.title} oninput={({ currentTarget: box }) => { typed[id] = { ...mine, title: box.value } }} /></label>
  <label>Due <input type="date" value={mine.due ?? now.due} oninput={({ currentTarget: box }) => { typed[id] = { ...mine, due: box.value } }} /></label>
  <button>Save</button>
  <button type="button" onclick={end}>Cancel</button>
</form>
{/if}
