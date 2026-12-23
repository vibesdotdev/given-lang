<script lang="ts">
  type User = { id: number; name: string; active: boolean }
  type Session = { id: number; userId: number }

  let users = $state<User[]>([])
  let sessions = $state<Session[]>([])
  const activeUsers = $derived(users.filter((u) => u.active))

  function removeUser(id: number) {
    users = users.filter((u) => u.id !== id)
    sessions = sessions.filter((s) => s.userId !== id)
  }

  function deactivate(id: number) {
    const user = users.find((u) => u.id === id)
    if (user) user.active = false
  }

  function signIn(userId: number) {
    const user = users.find((u) => u.id === userId)
    if (!user?.active) return
    sessions.push({ id: Date.now(), userId })
  }

  function exportCsv() {
    const rows = users.map((u) => `${u.id},${u.name}`)
    navigator.clipboard.writeText(rows.join('\n'))
  }
</script>

<ul>
  {#each activeUsers as user (user.id)}
    <li>
      {user.name}
      <button onclick={() => signIn(user.id)}>Sign in</button>
      <button onclick={() => deactivate(user.id)}>Deactivate</button>
      <button onclick={() => removeUser(user.id)}>Remove</button>
    </li>
  {/each}
</ul>
