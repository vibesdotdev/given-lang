<!-- For an address that nothing is at, or no longer. -->
<script lang="ts">
  import { whenLost } from './pages'
  let { title, to, name, app }: { title: string; to: string; name: string; app: string } = $props()
  const tab = $derived(`${title.replace(/\.$/, '')}${app ? ` – ${app}` : ''}`)
</script>

<svelte:head>
  <title>{tab}</title>
</svelte:head>
<h1 {@attach whenLost}>{title}</h1>
<p><a href={to}>Go to {name}</a></p>
