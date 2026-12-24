«if on»
{#if $«bring "here" from "pages"».page && [«each p in on»«bring camel p.called from "addresses"»«between», «end»].includes($here.page)}
«end»
<nav«show below» aria-label="«attr page.words.sections»">
  <ul role="list">
    «each s in sections»
    «if s.only»{#if $here.page === «bring camel s.only from "addresses"»}«end»<li><a href="#«s.id»">«html s.title»</a></li>«if s.only»{/if}«end»
    «end»
  </ul>
</nav>
«if on»
{/if}
«end»
