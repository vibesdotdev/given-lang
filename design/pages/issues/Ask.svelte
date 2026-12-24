<!-- Ask before removing an issue. -->
<script lang="ts">
  import { listens, shows, type Question } from './ask'

  let asked: Question | undefined = $state.raw()
  let dialog: HTMLDialogElement | undefined = $state()
  listens((q) => { asked = q })
  /** Closed, the keyboard is back on the button, and moves on from there when that goes away. */
  const yes = () => { const { run } = asked!; dialog!.close(); run() }
</script>

<!-- A browser says that a dialog closed a moment after it did. Someone quick has asked again by then, which is a question of its own. -->
{#key asked}{#if asked}
  <dialog bind:this={dialog} role="alertdialog" aria-labelledby="ask" onclose={() => { if (!dialog?.open) asked = undefined }} {@attach shows}>
    <p id="ask">{asked.text}</p>
    <button onclick={() => dialog!.close()}>Cancel</button>
    <button onclick={yes}>{asked.yes}</button>
  </dialog>
{/if}{/key}
