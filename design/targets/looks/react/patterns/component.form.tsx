«brought»
import { useState, type FormEvent } from 'react'
import { follow } from './follow'

const blank = { «each f in fields»«camel f.name»: «show f as blank»«between», «end» }

«show says as about»
export function «pascal called»() {
  «show follows»
  const [values, setValues] = useState(blank)
  function add(event: FormEvent) {
    event.preventDefault()
    if («bring "change" from "given"»(() => «show all as list».add({ ...values }))) setValues(blank)
  }
  return (
    <form aria-label="«attr label»" onSubmit={add}>
      «each f in fields»
      «show f as field»
      «end»
      <button>«html label»</button>
    </form>
  )
}
