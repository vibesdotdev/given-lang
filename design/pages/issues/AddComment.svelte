<!-- Show a form to add a comment with text. It belongs to the issue whose page this is. -->
<script lang="ts" module>
  import { unsaved } from './pages'
  const typed: Record<number, { text: string }> = $state({})
  unsaved(() => Object.values(typed).some((x) => x.text))
</script>
<script lang="ts">
  import { change } from './logic/given'
  import { comments } from './logic/things/comment'

  let { issue }: { issue: number } = $props()
  function add(event: SubmitEvent) {
    event.preventDefault()
    if (change(() => comments.add({ text: '', ...typed[issue], issue }))) delete typed[issue]
  }
</script>

<form aria-label="Add comment" onsubmit={add}>
  <label>Text <input value={typed[issue]?.text ?? ''} oninput={({ currentTarget: box }) => { typed[issue] = { text: box.value } }} /></label>
  <button>Add comment</button>
</form>
