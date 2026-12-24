<script lang="ts">
  import './logic/index'
  import './layout.css'
  import './page.css'
  import './edit.css'
  import './pages.css'
  import { change } from './logic/given'
  import { issues } from './logic/things/issue'
  import { keepPlace, why } from './page'
  import { arrived, here, isAt, starts } from './pages'
  import { ISSUE, PAGES, PEOPLE } from './places'
  import AddIssue from './AddIssue.svelte'
  import AddPerson from './AddPerson.svelte'
  import Ask from './Ask.svelte'
  import Issue from './Issue.svelte'
  import None from './None.svelte'
  import OpenIssues from './OpenIssues.svelte'
  import People from './People.svelte'

  $effect(() => starts(PAGES))
  const issue = $derived($here.page === ISSUE ? $issues.find((x) => isAt($here, x)) : undefined)
  const name = $derived(!$here.page ? 'Nothing here' : $here.page === ISSUE ? (issue ? issue.title || `Issue ${issue.id}` : `No issue ${$here.which}`) : $here.page.name)
  $effect(() => { document.title = name ? `${name} – Tracker` : 'Tracker' })
  $effect(() => { void $here; change(() => {}); arrived() }) // what was refused before is no longer said
</script>

<header>
  {#if name}<p><a href="/">Tracker</a></p>{:else}<h1><a href="/">Tracker</a></h1>{/if}
  <nav aria-label="Pages">
    <ul role="list">
      {#each PAGES.filter((p) => !p.by && p.name) as p (p.at)}<li><a href={p.at} aria-current={$here.page === p ? 'page' : undefined}>{p.name}</a></li>{/each}
    </ul>
  </nav>
</header>
{#key $here.path}
<main {@attach keepPlace}>
  {#if !$here.page}
    <None title="There is nothing at this address." />
  {:else if $here.page === ISSUE}
    {#if issue}<Issue id={issue.id} />{:else}<None title="There is no issue {$here.which}." />{/if}
  {:else if $here.page === PEOPLE}
    <h1>People</h1>
    <People />
    <AddPerson />
  {:else}
    <OpenIssues />
    <AddIssue />
  {/if}
  <p role="alert" {@attach why}></p>
</main>
{/key}
<Ask />
