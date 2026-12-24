<script lang="ts">
  // Who is signed in, the way out, and how to come in.
  import { signing } from './logic/index'
</script>

{#if $signing}
{#if $signing.in}
<p class="signs">Signed in as {$signing.name} <button type="button" onclick={() => signing.leave()}>Sign out</button> <button type="button" onclick={() => signing.leave(true)}>Sign out everywhere</button></p>
{:else if $signing.anyone}
<p class="signs">You aren’t signed in. To come in, open the link that you were given{#if $signing.open}, or <a href="/given/enter">sign up</a>{/if}.</p>
{:else}
<p class="signs">Nobody is here yet. The server says the link for the first one in its own window.</p>
{/if}
{/if}

<style>
  .signs { margin: 0 }
</style>
