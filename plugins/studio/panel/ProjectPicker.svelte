<script lang="ts">
  // Dialog to select an existing Given project folder/file or create a new project folder.
  import type { ProjectEntry } from '../host/state.ts'
  import type { Link } from './link.ts'

  interface BrowseResult {
    dir: string
    parent: string
    hasProject: boolean
    dirs: { name: string; path: string; hasProject: boolean }[]
    files: string[]
  }

  let { recent, startDir, link, canCancel = false, onOpen, onCancel, onAiSettings }: {
    recent: ProjectEntry[]
    startDir: string
    link: Link
    canCancel?: boolean
    onOpen: (path: string, create?: boolean, file?: string) => Promise<string>
    onCancel?: () => void
    onAiSettings: () => void
  } = $props()

  let listing = $state<BrowseResult | null>(null)
  let newName = $state('')
  let typedPath = $state('')
  let error = $state('')
  let busy = $state(false)

  async function load(dir?: string) {
    error = ''
    const res = await link.query<BrowseResult>('browse', { dir: dir ?? startDir })
    if (res.why) error = res.why
    else if (res.data) listing = res.data
  }

  $effect(() => { void load(startDir) })

  async function openTarget(path: string, create = false, file = '') {
    busy = true
    error = ''
    const why = await onOpen(path, create, file)
    busy = false
    if (why) error = why
  }

  async function createNew(e: Event) {
    e.preventDefault()
    const name = newName.trim()
    if (!name) return
    const base = listing?.dir || startDir
    const sep = base.endsWith('/') ? '' : '/'
    await openTarget(name.startsWith('/') || name.startsWith('~') ? name : `${base}${sep}${name}`, true)
  }

  async function openTyped(e: Event) {
    e.preventDefault()
    if (!typedPath.trim()) return
    await openTarget(typedPath.trim(), false)
  }
</script>

<main class="picker">
  <header>
    <h1>Choose or create a project</h1>
    <div class="actions">
      <button type="button" class="link" onclick={onAiSettings}>AI settings</button>
      {#if canCancel && onCancel}<button type="button" class="link" onclick={onCancel}>Back to project</button>{/if}
    </div>
  </header>
  <p>Open a folder with a <code>main.given</code>, open a specific <code>.given</code> file, or start a new app in an empty folder.</p>

  {#if error}<p class="took" role="alert">{error}</p>{/if}

  <section class="panel" aria-labelledby="create-heading">
    <h2 id="create-heading">Create a new project</h2>
    <form class="row" onsubmit={createNew}>
      <input bind:value={newName} placeholder="New folder name (e.g. my-app) or full path" autocomplete="off" spellcheck="false" />
      <button type="submit" disabled={busy || !newName.trim()}>Create &amp; design</button>
    </form>
  </section>

  {#if recent.length}
    <section class="panel" aria-labelledby="recent-heading">
      <h2 id="recent-heading">Recent &amp; nearby</h2>
      <ul class="list">
        {#each recent as item (item.path)}
          <li>
            <button type="button" class="item" disabled={busy} onclick={() => openTarget(item.path)}>
              <b>{item.name}</b>
              <small>{item.path}</small>
              <span class={['badge', { given: item.hasProject }]}>{item.hasProject ? 'Given project' : 'Empty folder'}</span>
            </button>
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  <section class="panel" aria-labelledby="browse-heading">
    <div class="browse-head">
      <h2 id="browse-heading">Browse folders</h2>
      {#if listing}
        <code class="path">{listing.dir}</code>
      {/if}
    </div>
    {#if listing}
      <div class="go">
        {#if listing.parent}<button type="button" class="plain small" disabled={busy} onclick={() => load(listing!.parent)}>Up</button>{/if}
        <button type="button" class="small" disabled={busy} onclick={() => openTarget(listing!.dir)}>
          {listing.hasProject ? 'Open this project' : 'Use this folder'}
        </button>
      </div>
      {#if listing.files.length}
        <div class="files">
          {#each listing.files as f (f)}
            <button type="button" class="plain small" disabled={busy} onclick={() => openTarget(listing!.dir, false, f)}>{f}</button>
          {/each}
        </div>
      {/if}
      <ul class="list dirs">
        {#each listing.dirs as d (d.path)}
          <li>
            <button type="button" class="item" disabled={busy} onclick={() => load(d.path)}>
              <b>{d.name}/</b>
              {#if d.hasProject}<span class="badge given">Given project</span>{/if}
            </button>
            {#if d.hasProject}
              <button type="button" class="plain small" disabled={busy} onclick={() => openTarget(d.path)}>Open</button>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
    <form class="row" onsubmit={openTyped}>
      <input bind:value={typedPath} placeholder="Or enter a folder or .given file path…" autocomplete="off" spellcheck="false" />
      <button type="submit" class="plain" disabled={busy || !typedPath.trim()}>Open path</button>
    </form>
  </section>
</main>

<style>
  .picker { grid-column: 1 / -1; display: grid; align-content: start; gap: 1.25rem; padding: 2rem 1.25rem; width: 100%; max-width: 44rem; margin-inline: auto; overflow-y: auto; color: var(--quiet); }
  header { display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }
  .actions { display: flex; gap: 1rem; }
  h1 { margin: 0; font: 400 2rem/1.15 var(--book); letter-spacing: -.02em; color: var(--ink); }
  h2 { margin: 0; font: 600 .875rem/1.4 var(--plain); color: var(--ink); }
  p { margin: 0; }
  .panel { display: grid; gap: .625rem; padding: 1rem; border: 1px solid var(--line); border-radius: .75rem; background: var(--tint); }
  .row { display: flex; gap: .5rem; }
  .row input { flex: 1; }
  .row button { white-space: nowrap; }
  .browse-head { display: flex; align-items: baseline; justify-content: space-between; gap: .75rem; flex-wrap: wrap; }
  .path { font-size: .8125rem; color: var(--quiet); overflow-wrap: anywhere; }
  .small { min-height: 2rem; padding: .2rem .75rem; font-size: .875rem; }
  .files { display: flex; flex-wrap: wrap; gap: .375rem; }
  .list { list-style: none; margin: 0; padding: 0; display: grid; gap: .25rem; }
  .dirs { max-height: 14rem; overflow-y: auto; }
  .list li { display: flex; align-items: center; gap: .5rem; }
  .item { flex: 1; justify-content: flex-start; text-align: left; gap: .625rem; padding: .45rem .625rem; min-height: 2.25rem; background: var(--pane); color: var(--ink); border: 1px solid var(--line); font-weight: 400; }
  .item:hover { background: var(--bg); border-color: var(--go); }
  .item b { font-weight: 500; }
  .item small { color: var(--quiet); font-size: .8125rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-right: auto; }
  .badge { font-size: .75rem; padding: .125rem .45rem; border-radius: .375rem; background: var(--tint); color: var(--quiet); margin-left: auto; white-space: nowrap; }
  .badge.given { background: var(--good-bg); color: var(--good); }
</style>
