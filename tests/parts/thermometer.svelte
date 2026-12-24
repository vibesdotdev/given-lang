<!-- Written by hand for the tests. -->
<script lang="ts">
  let { moneySpent, budget }: { moneySpent: number; budget: number | undefined } = $props()
  const share = $derived(budget && budget > 0 ? Math.min(1, Math.max(0, moneySpent / budget)) : 0)
</script>

<div class="both">
  <div class="tube"><div class="full" style:height="{share * 100}%"></div></div>
  <dl>
    <dt>Budget</dt>
    <dd>{budget}</dd>
    <dt>Money spent</dt>
    <dd>{moneySpent}</dd>
  </dl>
</div>

<style>
  .both { display: flex; gap: 1rem; color: var(--ink); }
  .tube { flex: none; display: flex; align-items: flex-end; width: 2rem; height: 12rem; border: 2px solid var(--edge); border-radius: 1rem; overflow: clip; }
  .full { width: 100%; background: var(--strong); }
  dl { min-width: 0; margin: 0; }
  dd { margin: 0; font-size: 1.5rem; overflow-wrap: anywhere; }
</style>
