«brought»
import { follow } from './follow'

«show says as about»
export function «pascal called»() {
  «show follows»
  return (
    <section aria-labelledby="«id»">
      <h«level» id="«id»">«html label»</h«level»>
      <ul role="list">
        {«show list as now»«if order»«show order as sorted»«end».map((«safe camel thing») => (
          <li key={«safe camel thing».id}>
            «if first»
            <span id={«show row»}>«show first as cell»</span>
            «end»
            «if rest»
            <dl«if not first» id={«show row»}«end»>
              «each c in rest»
              <div><dt>«html c.label»</dt> <dd>«show c as cell»</dd></div>
              «end»
            </dl>
            «end»
            «each c in controls»
            «if c.only»{«show c.only as now».some((x) => x.id === «safe camel thing».id) && («end»«show c as control»«if c.only»)}«end»
            «end»
          </li>
        ))}
        {«show list as now».length === 0 && <li>«html page.words.nothing»</li>}
      </ul>
    </section>
  )
}
