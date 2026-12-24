<script lang="ts">
  // Who is signed in, the way out, and links that let someone in.
  import { signing } from './logic/index'
  const day = (x: string) => new Date(x).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
  let copied = $state(0)
  async function copy(id: number, link: string) { try { await navigator.clipboard.writeText(link); copied = id } catch { copied = 0 } }
</script>

{#if $signing}
<section class="signing" aria-label="Signing in">
  {#if $signing.in}
  <p>Signed in as {$signing.name} <button type="button" onclick={() => signing.leave()}>Sign out</button> <button type="button" onclick={() => signing.leave(true)}>Sign out everywhere</button></p>
  {:else if $signing.anyone}
  <p>You aren’t signed in. To come in, open the link that you were given.</p>
  {:else}
  <p>Nobody is here yet. The server says the link for the first one in its own window.</p>
  {/if}
  {#each $signing.links as { id, name, link } (id)}
  <div role="status">
    <label>This lets someone in as {name}, once, within 7 days. Give it only to them. <input readonly value={link} onfocus={({ currentTarget: box }) => box.select()} /></label>
    <button type="button" onclick={() => copy(id, link)}>{copied === id ? 'Copied' : 'Copy'}</button> <button type="button" onclick={() => signing.putAway(id)}>Done</button>
  </div>
  {/each}
  {#each $signing.notices as { id, by, made, used } (id)}
  <p role="status">{by} made a link on {day(made)} that lets someone in as you. {used ? 'It was used. If that wasn’t you, sign out everywhere.' : 'It wasn’t used.'} <button type="button" onclick={() => signing.knows(id)}>I know</button></p>
  {/each}
  {#each $signing.came as { id, name, at } (id)}
  <p role="status">{name} came in on {day(at)}, by the link that you made. If that wasn’t {name}, make a new link for {name}, who can sign out everywhere with it. <button type="button" onclick={() => signing.knows(id)}>I know</button></p>
  {/each}
</section>
{/if}

<style>
  .signing { display: grid; gap: .5rem; padding: .5rem 1rem; font-size: .9rem }
  .signing p { margin: 0 }
  .signing input { width: 100% }
</style>
