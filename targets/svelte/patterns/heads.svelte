<svelte:head>
  «if about»
  <meta name="description" content="«attr about»" />
  «end»
  «if at»
  <link rel="canonical" href="«attr at»{$here.path}" />
  «end»
  <meta property="og:type" content="website" />
  «if title»
  <meta property="og:title" content="«attr title»" />
  «end»
  «if about»
  <meta property="og:description" content="«attr about»" />
  «end»
  «if at»
  <meta property="og:url" content="«attr at»{$here.path}" />
  «end»
  «if picture»
  <meta property="og:image" content="«attr picture»" />
  «end»
  «if shows»
  <meta property="og:image:alt" content="«attr shows»" />
  «end»
  <meta name="twitter:card" content="summary«if picture»_large_image«end»" />
</svelte:head>
