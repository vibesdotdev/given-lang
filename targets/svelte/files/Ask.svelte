<!-- Asks before something is removed. -->
<script lang="ts">
  import './edit.css'
  import { listens, type Question } from './ask'
  import { shows } from './kept'

  let asked: Question | undefined = $state.raw()
  let dialog: HTMLDialogElement | undefined = $state()
  // The browser says that it closed a moment later, when it may be open again.
  listens((q) => { asked = q; if (dialog && !dialog.open) dialog.showModal() })
  /** Closed, the keyboard is back on the button, and moves on from there when that goes away. */
  const yes = () => { const { run } = asked!; dialog!.close(); run() }
</script>

{#if asked}
  <dialog bind:this={dialog} role="alertdialog" aria-labelledby="ask" onclose={() => { if (!dialog?.open) asked = undefined }} {@attach shows}>
    <p id="ask">{asked.text}</p>
    <button onclick={() => dialog!.close()}>Cancel</button>
    <button onclick={yes}>Remove</button>
  </dialog>
{/if}
