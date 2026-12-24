<script>
  import { fade, slide } from 'svelte/transition'
  import { add, again, byName, given, listen, playing, refused, set, world } from './store.js'
  import Player from './Player.svelte'
  import Switch from './Switch.svelte'

  let now = $state.raw({ teams: [], players: [], playing: [], refused: '' })
  listen(() => { now = { teams: world.teams, players: byName(world.players).map((p) => ({ ...p })), playing: playing().map((p) => ({ ...p })), refused } })
  const empty = () => ({ name: '', joined: '', score: '', role: 'guest', playing: false, team: '' })
  let fresh = $state(empty())
  const send = (e) => { e.preventDefault(); if (add({ ...$state.snapshot(fresh), team: +fresh.team })) fresh = empty() }
  window.given = { ...given, again: () => { fresh = empty() } }
</script>

<main>
  <header class="top">
    <h1>Club</h1>
    <p>Everybody plays on Sunday.</p>
  </header>
  <div class="tiles">
    <div class="tile"><div>Playing now</div><output>{now.playing.length}</output></div>
    <button onclick={again}>Start again</button>
  </div>
  <form onsubmit={send} aria-label="Add player">
    <p><input id="n" bind:value={fresh.name} /><br /><label for="n">Name</label></p>
    <p><label for="j">Joined</label><input id="j" type="date" bind:value={fresh.joined} /></p>
    <p><label for="s">Score</label><input id="s" type="number" required step="1" bind:value={fresh.score} /></p>
    <p><label for="r">Role</label><select id="r" bind:value={fresh.role}>{#each ['captain', 'guest', 'member'] as r}<option>{r}</option>{/each}</select></p>
    <Switch label="Playing" on={fresh.playing} change={(on) => { fresh.playing = on }} />
    <p><label for="t">Team</label><select id="t" required bind:value={fresh.team}><option value="" disabled hidden>Choose</option>{#each now.teams as t (t.id)}<option value={t.id}>{t.name}</option>{/each}</select></p>
    <button>Add player</button>
  </form>
  <section aria-labelledby="players">
    <h2 id="players" tabindex="-1">Players</h2>
    {#if now.players.length}
      <ol>{#each now.players as p (p.id)}<li transition:slide><Player {p} teams={now.teams} full /></li>{/each}</ol>
    {:else}<p in:fade>Nobody here</p>{/if}
  </section>
  <section aria-labelledby="active">
    <h2 id="active" tabindex="-1">Active players</h2>
    <ul>{#each now.playing as p (p.id)}<li out:fade><Player {p} teams={now.teams} /></li>{/each}</ul>
  </section>
  {#if now.refused}<div role="alert" class="snack" transition:fade>Sorry! {now.refused}</div>{/if}
</main>

<style>
  main { max-width: 50rem; margin: auto; font-family: system-ui; overflow-wrap: anywhere }
  .tiles { display: flex; gap: 1rem; align-items: center }
  .tile output { font-size: 2rem }
  form p { margin: .3rem 0 } input, select { max-width: 100% }
  ol, ul { list-style: none; padding: 0 }
  li { border-top: 1px solid #ccc }
</style>
