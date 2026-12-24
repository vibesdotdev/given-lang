<script lang="ts">
  // The app that comes out at the end. It really keeps the limit.
  let { limit, note }: { limit: number; note: string } = $props()
  const stages = [['planned', 'Planned'], ['doing', 'Doing'], ['done', 'Done']] as const
  let tasks = $state([['Book the room', 'Ana', 'doing'], ['Write the invitation', 'Ana', 'doing'], ['Ask the baker', 'Ana', 'doing'], ['Find a projector', 'Ana', 'planned'], ['Print the badges', 'Ben', 'planned'], ['Choose a date', 'Ben', 'done']].map(([title, who, stage], id) => ({ id, title: title!, who: who!, stage: stage! })))
  let said = $state(''), over = $state(''), held: { id: number; x: number; y: number; dx: number; dy: number } | null = $state(null)

  function move(id: number, to: string) {
    const t = tasks[id]!
    said = ''
    if (t.stage === to) return
    if (to === 'doing' && tasks.filter((x) => x.stage === 'doing' && x.who === t.who).length >= limit) said = `${t.who} can’t have more than ${limit} tasks in progress.`
    else t.stage = to
  }
  /** The button that was pressed goes to another list with its task, and should still have the focus there. */
  function press(e: MouseEvent, id: number, to: string) {
    const board = (e.currentTarget as HTMLElement).closest('.board')!
    move(id, to)
    requestAnimationFrame(() => (board.querySelector(`[data-id="${id}"] button:last-child`) as HTMLElement | null)?.focus())
  }
  const under = (e: PointerEvent) => (document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-stage]') as HTMLElement | null)?.dataset.stage ?? ''
  const take = (e: PointerEvent, id: number) => { if (e.button || (e.target as HTMLElement).closest('button')) return; e.preventDefault(); held = { id, x: e.clientX, y: e.clientY, dx: 0, dy: 0 } }
</script>

<svelte:window onpointermove={(e) => { if (held) { held.dx = e.clientX - held.x; held.dy = e.clientY - held.y; over = under(e) } }}
  onpointerup={(e) => { if (!held) return; const to = under(e), id = held.id; held = null; over = ''; if (to) move(id, to) }} onpointercancel={() => { held = null; over = '' }} />

<div class="app"><div class="app-bar"><b>Your app</b><span>{note}</span></div>
<div class="board">
  {#each stages as [stage, name], i (stage)}
    <section data-stage={stage} class:over={over === stage} aria-label={name}><h3>{name}</h3>
      {#each tasks.filter((t) => t.stage === stage) as t (t.id)}
        <!-- svelte-ignore a11y_no_static_element_interactions (the buttons do the same) -->
        <div class="task" class:held={held?.id === t.id} data-id={t.id} onpointerdown={(e) => take(e, t.id)} style:transform={held?.id === t.id ? `translate(${held.dx}px, ${held.dy}px)` : null}>
          {t.title}<small>{t.who}</small>
          <div>{#if i > 0}<button type="button" onclick={(e) => press(e, t.id, stages[i - 1]![0])} aria-label="Move {t.title} to {stages[i - 1]![1]}">←</button>{/if}{#if i < 2}<button type="button" class="on" onclick={(e) => press(e, t.id, stages[i + 1]![0])} aria-label="Move {t.title} to {stages[i + 1]![1]}">→</button>{/if}</div>
        </div>
      {/each}
    </section>
  {/each}
</div>
<p class="told" role="status">{said}</p></div>
