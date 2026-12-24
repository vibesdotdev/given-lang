«show says as about»
<script lang="ts">
  «brought»

  const blank = () => ({ «each f in fields»«camel f.name»: «show f as blank»«between», «end» })
  let values = $state(blank())
  «if seam»async «end»function add(event: SubmitEvent) {
    event.preventDefault()
    if («if seam»await «end»«bring "change" from "given"»(() => «show all as whole».add({ ...values }))) values = blank()
  }
</script>

<form«show below» aria-label="«attr label»" onsubmit={add}>
  «each f in fields»
  «show f as field»
  «end»
  <button>«html label»</button>
</form>
