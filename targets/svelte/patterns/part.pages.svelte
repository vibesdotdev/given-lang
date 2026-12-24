<nav«show below» aria-label="Pages">
  <ul role="list">
    «each l in links»
    <li><a href="«attr l.at»" aria-current={$«bring "here" from "pages"».page === «bring camel l.called from "addresses"» ? 'page' : undefined}>«html l.label»</a></li>
    «end»
  </ul>
</nav>
