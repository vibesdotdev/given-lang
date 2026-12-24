<!-- Show the status, due and person of each issue on its page. Put its comments and the form to add a comment on the page of each issue. -->
<script lang="ts">
  import { removeIssue } from './logic/buttons/remove-issue'
  import { comments } from './logic/things/comment'
  import { issues } from './logic/things/issue'
  import { people } from './logic/things/person'
  import { ask } from './ask'
  import { whenLost } from './pages'
  import AddComment from './AddComment.svelte'
  import ChangeIssue from './ChangeIssue.svelte'

  let { id }: { id: number } = $props()
  const issue = $derived($issues.find((x) => x.id === id))
  const its = $derived($comments.filter((x) => x.issue === id).reverse())
</script>

{#if issue}
<h1 id="issue" {@attach whenLost}>{issue.title || `Issue ${id}`}</h1>
<dl>
  <div><dt>Status</dt> <dd>{issue.status}</dd></div>
  <div><dt>Due</dt> <dd>{issue.due}</dd></div>
  <div><dt>Person</dt> <dd>{$people.find((x) => x.id === issue.person)?.name}</dd></div>
</dl>
<p><button aria-describedby="issue" onclick={() => ask(`Remove “${issue.title || `issue ${id}`}”?`, 'Remove', () => removeIssue(id))}>Remove</button></p>
<ChangeIssue {id} />
<section aria-labelledby="comments">
  <h2 id="comments">Comments</h2>
  <ul role="list">
    {#each its as comment (comment.id)}
    <li><span>{comment.text}</span></li>
    {:else}
    <li>Nothing here.</li>
    {/each}
  </ul>
</section>
<AddComment issue={id} />
{/if}
