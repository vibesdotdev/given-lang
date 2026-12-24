«if asks»
<div class="find" role="search" aria-label="«attr label»">
  «if search»
  <label>«html search.label» <input type="search" value={$theSearch.search} oninput={({ currentTarget: box }) => theSearch.type(box.value)} onchange={theSearch.settled} /></label>
  «end»
  «each f in filters»
  <label>«html f.label» <select value={$theSearch.by[«quoted f.name»]} onchange={({ currentTarget: box }) => theSearch.choose(«quoted f.name», box.value)}><option value="">«html page.words.any»</option>«show f as options»</select></label>
  «end»
  «if sorts»
  <label>«html page.words.sort» <select value={$theSearch.sort} onchange={({ currentTarget: box }) => theSearch.sort(box.value)}><option value="">«html own.label»</option>«each s in sorts»<option value="«attr s.at»">«html s.label»</option>«end»</select></label>
  «end»
  «if narrows»
  {#if narrows($theSearch)}<button type="button" onclick={({ currentTarget }) => theSearch.clear(currentTarget)}>«html page.words.clear»</button>{/if}
  «end»
</div>
«end»
<p class="found" aria-hidden="true">{theCount}</p>
<p class="heard" role="status" {@attach heard(theCount)}></p>
