<script lang="ts">
  // The film. It plays by itself, and everything in it can be pressed. How things move comes from way.blood.
  import { onMount, tick } from 'svelte'
  import { CHAPTERS, SCENES, type Card } from './scenes'
  import { mover } from './way'

  type Said = { html: string; code: string }
  /** `thing`, `start` and `limit` are sentences of the bike shop with their real code, `mine` is a piece somebody edited, and the others are what might be added. */
  type Told = { thing: Said; start: Said; limit: Said; mine: string; board: string; green: string; count: number; refusal: string; belongs: string; follows: string; tried: number }
  let { told }: { told: Told } = $props()

  const CARDS: Card[] = ['note', 'words', 'code', 'tries', 'pieces', 'app', 'window', 'alone', 'given', 'loose', 'exact', 'means', 'belongs', 'hole', 'tested', 'setting', 'sees', 'begin', 'without', 'can', 'cant']
  /** `running`: this scene goes on. `auto`: and then the next one comes. */
  let i = $state(0), beat = $state(0), t = $state(0), running = $state(false), auto = $state(true), still = false, stage: HTMLElement
  type Bike = { name: string; stage: 'waiting' | 'started' | 'ready' }
  const all = (): Bike[] => [{ name: 'Red city bike', stage: 'waiting' }, { name: 'Cargo bike', stage: 'started' }, { name: 'Blue racer', stage: 'started' }, { name: 'Folding bike', stage: 'ready' }]
  let bikes = $state(all()), refused = $state(false)
  const scene = $derived(SCENES[i]!), id = $derived(scene.id), over = $derived(i === SCENES.length - 1 && t >= scene.lasts)

  const LISTS = $derived([['Waiting repairs', 'waiting', 'Start'], ['Repairs in progress', 'started', 'Finish'], [id === 'yours' && beat > 0 ? 'Ready for you' : 'Repairs to collect', 'ready', 'Collected']] as const)
  const board = $derived(id === 'show' && beat > 0), green = $derived(id === 'tell' && beat > 1)
  const lit = $derived((id === 'limit' || id === 'change') && beat > 0 ? 2 : id === 'tries' || id === 'tell' ? 3 : -1)
  const words = $derived([told.thing.html, told.start.html, (id === 'change' && beat > 0) || id === 'tell' || id === 'tries' ? three : told.limit.html].concat(id === 'tries' ? [told.board] : id === 'tell' && beat > 0 ? [told.green] : []))
  const three = $derived(told.limit.html.replace(/>2</, '>3<'))
  /** The shop can repair three at once from the moment that sentence is changed. */
  const most = $derived((id === 'change' && beat > 0) || id === 'piece' || id === 'yours' || id === 'tell' ? 3 : 2)
  /** What is being talked about. A small screen has only that. */
  const current = $derived.by(() => { let when = -1, is: Card | undefined; for (const x of scene.show) for (const at of [x.at, x.then?.[0] ?? 99]) if (at <= t && at >= when) { when = at; is = x.card } return is ?? scene.show[0]?.card })
  const chapter = $derived(CHAPTERS.findIndex((x) => x.scenes.includes(scene)))
  /** How far a chapter is, from 0 to 1. */
  const far = (n: number) => { const all = CHAPTERS[n]!.scenes, at = all.indexOf(scene); return n < chapter ? 1 : n > chapter ? 0 : (all.slice(0, at).reduce((x, y) => x + y.lasts, 0) + Math.min(t, scene.lasts)) / all.reduce((x, y) => x + y.lasts, 0) }

  function press(bike: Bike) {
    if (bike.stage === 'waiting' && bikes.filter((b) => b.stage === 'started').length >= most) { refused = true; return }
    refused = false
    if (bike.stage === 'ready') bikes = bikes.filter((b) => b !== bike)
    else bike.stage = bike.stage === 'waiting' ? 'started' : 'ready'
  }
  function happens() { if (id === 'limit' && beat === 1) refused = true; if (id === 'change' && beat === 2) bikes[0]!.stage = 'started' }

  let moves: Awaited<ReturnType<typeof mover>> | undefined, frame = 0, last = 0
  const due = (card: Card) => t >= SCENES[i]!.show.find((x) => x.card === card)!.at
  /** What has just become due comes up from below. */
  const come = (el: HTMLElement) => { const k = CARDS.indexOf(el.dataset.card as Card) * 3; if (el.dataset.waits) { delete el.dataset.waits; moves!.from(k + 1, 28, 0); moves!.from(k + 2, 0, 1) } }
  const cards = () => [...stage.querySelectorAll<HTMLElement>('[data-card]')]
  function place() {
    for (const el of cards()) {
      const k = CARDS.indexOf(el.dataset.card as Card) * 3
      el.style.transform = `translate(${moves!.at(k)}px, ${moves!.at(k + 1)}px)`; el.style.opacity = String(moves!.at(k + 2))
    }
  }
  function draw(now: number) {
    frame = 0
    const dt = last ? Math.min((now - last) / 1000, 0.25) : 0
    last = now
    const busy = moves?.step(dt) ?? false
    if (moves) place()
    if (running) {
      t = Math.min(t + dt, scene.lasts)
      const now = scene.beats.filter((x) => x <= t).length
      if (now > beat) { beat = now; happens() }
      if (moves) for (const el of cards()) if (due(el.dataset.card as Card)) come(el)
      if (t >= scene.lasts) { if (auto && i < SCENES.length - 1) void go(i + 1); else running = auto = false }
    }
    if (busy || running) frame = requestAnimationFrame(draw); else last = 0
  }
  const wake = () => { if (!frame) frame = requestAnimationFrame(draw) }

  /** As it is when everything in the scene has happened. */
  function end() { beat = scene.beats.length; t = scene.lasts; happens(); if (id === 'change') bikes[0]!.stage = 'started'; if (moves) for (const el of cards()) come(el) }
  async function go(n: number) {
    const was = new Map(cards().map((el) => [el.dataset.card, el.getBoundingClientRect()]))
    i = n; t = 0; refused = false; bikes = all(); if (['piece', 'yours'].includes(SCENES[n]!.id)) bikes[0]!.stage = 'started'; beat = 0
    if (still && matchMedia('(min-width: 47.01rem)').matches) end() // a small screen has one thing at a time, so there it still takes its time
    await tick()
    if (!moves || still) return
    for (const el of cards()) {
      const k = CARDS.indexOf(el.dataset.card as Card) * 3, from = was.get(el.dataset.card)
      el.style.transform = ''
      const to = el.getBoundingClientRect()
      const waits = !from && !due(el.dataset.card as Card)
      if (waits) el.dataset.waits = '1'; else delete el.dataset.waits
      moves.from(k, from ? from.left - to.left : 0, 0); moves.from(k + 1, from ? from.top - to.top : 28, waits ? 28 : 0); moves.from(k + 2, from ? moves.at(k + 2) : 0, waits ? 0 : 1)
    }
    place(); wake()
  }
  function play() {
    if (running) { running = auto = false; return }
    const done = t >= scene.lasts
    running = auto = true
    if (done) void go(i < SCENES.length - 1 ? i + 1 : 0)
    wake()
  }
  /** A film that plays goes on from there. One that doesn't shows that scene, and stops. */
  const step = (n: number) => { running = true; void go(Math.max(0, Math.min(SCENES.length - 1, n))); wake() }
  /** Whoever touches something wants to look at it, not have it taken away. */
  const touch = (does: () => void) => { if (running || t < scene.lasts) end(); running = auto = false; refused = false; does(); wake() }
  function key(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (e.key === 'ArrowRight') step(i + 1); else if (e.key === 'ArrowLeft') step(i - 1); else if (e.key === ' ' && !(e.target as HTMLElement).closest('button, a')) { e.preventDefault(); play() }
  }
  onMount(() => {
    still = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (still) { auto = false } else { running = true; wake() }
    mover('site/how.wasm', CARDS.length * 3).then((m) => { CARDS.forEach((_, k) => m.from(k * 3 + 2, 1, 1)); moves = m; for (const el of cards()) if (!due(el.dataset.card as Card)) { el.dataset.waits = '1'; m.from(CARDS.indexOf(el.dataset.card as Card) * 3 + 2, 0, 0) } place() }, () => {})
    return () => cancelAnimationFrame(frame)
  })
</script>

<svelte:window onkeydown={key} />

{#snippet bike(b: Bike, does: string)}<li><span>{b.name}</span><button type="button" class:large={green && does === 'Start'} class:asked={refused && does === 'Start'} onclick={() => touch(() => press(b))}>{does}</button></li>{/snippet}

<div class="film">
  <div class="middle" class:page={!scene.show.length}>
  <div class="caption">{#key i}<h1 aria-live="polite">{scene.say}</h1>{#if scene.more}<p class="more">{scene.more}</p>{/if}{/key}{#if scene.soon}<p class="soon">{scene.soon}</p>{/if}{#if id === 'end'}<p class="try-it"><a class="button" href="tour.html">Try it in your browser</a><a class="button plain" href="inside.html">Look inside a project</a></p>{/if}</div>

  <div class="stage s-{id}" bind:this={stage}>
    {#each scene.show as { card, says, then } (card)}
      <div class="part p-{card}" data-card={card} data-now={card === current ? 1 : undefined}>
      {#key `${i} ${then && t >= then[0]}`}<p class="label">{then && t >= then[0] ? then[1] : says}</p>{/key}
      <div class="plate is-{card}">
        {#if card === 'words'}
                    <ol>{#each words as w, n (n)}<li class:now={n === lit}>{@html w}</li>{/each}</ol>
        {:else if card === 'code'}
          <p class="name">{id === 'yours' ? 'RepairsToCollect.svelte' : 'shop-s007.ts, in TypeScript'}{#if id === 'yours' && beat > 0}<b>Yours</b>{/if}</p>
          <pre class:edited={id === 'yours' && beat > 0} class:before={id === 'yours' && beat === 0}><code>{@html id === 'yours' ? told.mine : told.limit.code}</code></pre>
        {:else if card === 'alone'}
          <ul class="points"><li>You have thousands of lines of code</li><li>To know what the app does, you read them, or hope</li><li>Every change is new code, and you may not notice what it broke</li></ul>
        {:else if card === 'given'}
          <ul class="points fine"><li>You have a page of sentences</li><li>To know what the app does, you read that page</li><li>Every change is checked against all your sentences</li><li>The code is yours too. If you stop using Given, the app still runs</li></ul>
        {:else if card === 'loose'}
          <p class="name">shop.given</p><p class="rough">No more than two bikes on the stand at once.</p>
        {:else if card === 'exact'}
          {#if id === 'loose'}<p class="name">given fmt shop.given</p>{/if}<p class="exactly">{@html told.limit.html}</p>{#if id === 'loose'}<p class="sum" class:yet={beat < 1}>You see what it wrote. If that isn’t what you meant, you change it.</p>{/if}
        {:else if card === 'belongs'}
          <p class="exactly">{@html told.belongs}</p>
        {:else if card === 'means'}
          <dl>{#each [['repairs in progress', 'You said which those are in another sentence: the ones somebody has started'], ['more than 2', 'Two is fine, three isn’t'], ['Never allow', 'If somebody tries to start a third, refuse and say why']] as [part, is], n (part)}<div class:yet={beat <= n}><dt>{part}</dt><dd>{is}</dd></div>{/each}</dl>
        {:else if card === 'hole'}
          <ol class="steps"><li>A customer brings in a bike</li><li class:yet={beat < 1}>You remove that customer</li><li class:yet={beat < 2} class="wrong">The repair is still there, and belongs to nobody</li></ol>
          <p class="mend" class:yet={beat < 3}>You could add this, or decide something else: <span>{@html told.follows}</span></p>
        {:else if card === 'tested'}
          <ul class="checks">{#each ['Add three repairs', 'Start two of them', 'Start the third, and see it refused'] as x, n (x)}<li class:yet={beat <= n}>{x}</li>{/each}</ul>
          <p class="sum" class:yet={beat < 4}><b>{told.tried.toLocaleString('en-US')}</b> tries, and it did what you wrote every time</p>
        {:else if card === 'setting'}
<pre><code><span class="c-comment"># Use ChatGPT, with OpenAI's Codex</span>{'\n'}GIVEN_COMMAND=<span class="c-string">"codex exec -"</span>{'\n\n'}<span class="c-comment"># Use an AI on your own computer</span>{'\n'}GIVEN_COMMAND=<span class="c-string">"ollama run llama3.2"</span></code></pre>
        {:else if card === 'begin'}
          <ol class="steps"><li>Install Given, which is one small program</li><li>Write your sentences in any text editor</li><li>In a terminal, type <code>given run app.given</code>. Your app opens in the browser</li></ol>
        {:else if card === 'without'}
          <p class="plain-text">At the end of this, there’s a page where you change a sentence and see the app change. It runs in your browser, and there’s nothing to install.</p>
        {:else if card === 'can'}
          <ul class="checks"><li>Web apps with lists, forms, buttons, search and several pages</li><li>Rules about how many, in what order, and what must never happen</li><li>Everything people enter is saved in a database: SQLite, Postgres or MySQL</li></ul>
        {:else if card === 'cant'}
          <ul class="checks"><li class="no">Letting people sign in to your app. We’re building that now</li><li class="no">Putting it online. The app runs on your own computer, until you or somebody else puts it on a server</li><li class="no">Unusual things, such as maps and that board. A programmer can add those</li></ul>
        {:else if card === 'sees'}
          <ul class="checks"><li>The sentences you’ve written</li><li class="no">None of your code, and nothing about your customers</li><li class="no">Given stops Claude Code from reading your files. If you use another AI, you have to switch that off yourself</li></ul>
        {:else if card === 'tries'}
          <ol>
            <li class:busy={beat === 0}><i></i>Your AI writes a board</li>
            {#if beat > 0}<li class:busy={beat === 1} class:wrong={beat > 1}><i></i>{beat === 1 ? 'Given drags a fourth bike to “Repairs in progress”' : 'A fourth bike could be dragged to “Repairs in progress”. That’s one too many, so your AI has to try again'}</li>{/if}
            {#if beat > 2}<li class:busy={beat === 3}><i></i>Your AI writes a better one</li>{/if}
            {#if beat > 3}<li class="fine"><i></i>Now the fourth bike jumps back. You try the board, and decide if it goes in</li>{/if}
          </ol>
        {:else if card === 'note'}
          {#if id === 'show'}<p class="name">board.png</p><svg viewBox="0 0 320 190" role="img" aria-label="A rough drawing of a board with three columns"><g fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 14L104 11L106 178L10 180Z M114 12L208 14L206 180L116 177Z M218 13L309 11L311 179L216 178Z"/><path d="M22 48L94 46L95 74L23 75Z M126 47L197 48L196 76L127 74Z M126 86L196 85L197 113L125 114Z M228 47L300 46L299 75L229 74Z"/></g><g fill="currentColor" font-size="15"><text x="22" y="35">waiting</text><text x="124" y="35">repairing</text><text x="228" y="35">collect</text></g></svg>
          {:else}<p class="speech">The Start button is easy to miss.</p>{/if}
        {:else if card === 'pieces'}
          <div class="grid" role="img" aria-label="{told.count} pieces, of which one is new">{#each { length: told.count } as _, n (n)}<i class:fresh={n === 17 && beat > 0}></i>{/each}</div>
        {:else if card === 'app'}
          <div class="screen" class:board>{#each LISTS as [name, at, does] (at)}<section class:renamed={name === 'Ready for you'}><h2>{name}</h2><ul>{#each bikes.filter((b) => b.stage === at) as b (b.name)}{@render bike(b, does)}{:else}<li class="none">None</li>{/each}</ul></section>{/each}</div>
          {#if refused}<p class="refused" role="alert">{told.refusal}</p>{/if}
        {:else}
          <div class="screen"><section><h2>Repairs to collect</h2><ul>{#each bikes.filter((b) => b.stage === 'ready') as b (b.name)}<li><span>{b.name}</span></li>{/each}</ul></section></div>
        {/if}
      </div></div>
    {/each}
  </div>
  </div>

  <div class="controls">
    <button type="button" class="play" onclick={play} aria-label={over ? 'Play again' : running ? 'Pause' : 'Play'}><svg viewBox="0 0 24 24" aria-hidden="true">{#if running}<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />{:else if over}<path d="M12 5V1.5L6.5 6.5 12 11.500V8a5 5 0 1 1-5 5H4a8 8 0 1 0 8-8z" />{:else}<path d="M7.500 4.500v15l12-7.500z" />{/if}</svg></button>
    <ol>{#each CHAPTERS as c, n (c.name)}<li style:flex-grow={c.scenes.length}><button type="button" aria-current={n === chapter ? 'step' : undefined} onclick={() => step(SCENES.indexOf(c.scenes[0]!))}><i><b style:transform="scaleX({far(n)})"></b></i><span>{c.name}</span></button></li>{/each}</ol>
    <button type="button" class="plain" disabled={i === 0} onclick={() => step(i - 1)}>Back</button>
    <button type="button" disabled={i === SCENES.length - 1} onclick={() => step(i + 1)}>Next</button>
  </div>
</div>
