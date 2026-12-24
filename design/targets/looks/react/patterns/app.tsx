«brought»
import { useEffect, useState } from 'react'
import { follow } from './follow'
import './logic/index'
«each x in page.pieces»
import { «pascal x.called» } from './«pascal x.called»'
«end»
«if page.places»

«each p in page.places»
«bring "connect" from "given"»('«p»', «bring "browser" from "store"»('«p»'))
«end»
«end»

function Why() {
  const [text, setText] = useState('')
  useEffect(() => «bring "refusal" from "given"».subscribe(setText), [])
  return <p role="alert">{text}</p>
}

export function App() {
  «each r in page.reads»
  const «show r as here» = follow(«show r as from»)
  «end»
  «if page.clock»
  useEffect(«bring "startClock" from "given"», [])
  «end»
  return (
    <>
      «if page.header»
      <header>
        «show title»
        «each p in page.header.parts»
        «show p as part»
        «end»
      </header>
      «end»
      <main>
        «if not page.header»
        «show title»
        «end»
        «each p in page.parts»
        «show p as part»
        «end»
        «if page.refuses»
        <Why />
        «end»
      </main>
    </>
  )
}
