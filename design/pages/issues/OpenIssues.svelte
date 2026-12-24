<!-- Show open issues as a list with title, person and the number of comments. Each issue in issues has a "Remove" button to remove that issue. -->
<script lang="ts">
  import { removeIssue } from './logic/buttons/remove-issue'
  import { openIssues } from './logic/sets/open-issues'
  import { comments } from './logic/things/comment'
  import { people } from './logic/things/person'
  import { ask } from './ask'
  import { addressOf } from './pages'
  import { ISSUE } from './places'
</script>

<section aria-labelledby="open-issues">
  <h2 id="open-issues">Open issues</h2>
  <ul role="list">
    {#each $openIssues as issue (issue.id)}
    <li>
      <span id="open-issues_{issue.id}"><a href={addressOf(ISSUE, issue)}>{issue.title || `issue ${issue.id}`}</a></span>
      <dl>
        <div><dt>Person</dt> <dd>{$people.find((x) => x.id === issue.person)?.name}</dd></div>
        <div><dt>Comments</dt> <dd>{$comments.filter((x) => x.issue === issue.id).length}</dd></div>
      </dl>
      <button aria-describedby="open-issues_{issue.id}" onclick={() => ask(`Remove “${issue.title || `issue ${issue.id}`}”?`, 'Remove', () => removeIssue(issue.id))}>Remove</button>
    </li>
    {:else}
    <li>Nothing here.</li>
    {/each}
  </ul>
</section>
