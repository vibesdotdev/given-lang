<!-- A box that is only drawn: the real one is there for the keyboard and for screen readers. -->
<script>
  let { label, on, change } = $props()
</script>

<label class="switch"><input type="checkbox" checked={on} onchange={async ({ currentTarget: box }) => { const to = box.checked; box.checked = on; await change(to); box.checked = on }} /><span class="track" aria-hidden="true"></span>{label}</label>

<style>
  .switch { position: relative; display: inline-flex; gap: .5rem; align-items: center }
  input { position: absolute; opacity: 0; width: 1px; height: 1px; margin: 0 }
  .track { width: 2rem; height: 1rem; border-radius: 1rem; background: #999 }
  input:checked + .track { background: green }
  input:focus-visible + .track { outline: 2px solid }
</style>
