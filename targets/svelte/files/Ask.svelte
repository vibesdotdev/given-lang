<!-- Asks before something is removed. -->
<script lang="ts">
  import './edit.css'
  import { listens, type Question } from './ask'
  import { shows } from './kept'

  let asked: Question | undefined = $state.raw()
  let dialog: HTMLDialogElement | undefined = $state()
  // The browser says that a dialog closed a moment after it did. By then the next question may be there, in a dialog of its own.
  listens((q) => { asked = q })
  /** Closed, the keyboard is back on the button, and moves on from there when that goes away. */
  const yes = () => { const { run } = asked!; dialog!.close(); run() }
</script>

{#key asked}{#if asked}
  <dialog bind:this={dialog} role="alertdialog" aria-labelledby="ask" onclose={() => { if (!dialog?.open) asked = undefined }} {@attach shows}>
    <p id="ask">{asked.text}</p>
    <button onclick={() => dialog!.close()}>Cancel</button>
    <button class="removes" onclick={yes}>Remove</button>
  </dialog>
{/if}{/key}
