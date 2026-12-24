<script lang="ts">
  import { whenLost } from './pages'
  let { title }: { title: string } = $props()
</script>

<h1 {@attach whenLost}>{title}</h1>
<p><a href="/">Go to Tracker</a></p>
