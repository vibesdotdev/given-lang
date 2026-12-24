// What the page about the way from words to an app shows (site/pages/how.html, site/way/Way.svelte). The checks are what `given` answers. The parts that an AI or a
// person writes are examples: Given can't hand those over yet, and the page says so.
import { code, curly, ink, names } from '../ink'

/** The rules of the board, in sentences that Given reads today. site/make.ts checks them. */
export const BOARD = `A person has a name.
A task has a title and a stage of planned, doing or done and belongs to a person.
Whenever a person is removed, remove tasks with person equals that person.
Refuse anything that leaves more than 3 tasks with stage equals doing per person.
There are never more than 3 tasks with stage equals doing per person.`

const n = names(BOARD)
const say = (text: string) => ink(text, n)

const first = `<script lang="ts">
  import { tasks, moveTask } from './logic'
  const stages = ['planned', 'doing', 'done'] as const
  let said = $state('')

  function drop(e: DragEvent, stage: typeof stages[number]) {
    const answer = moveTask(Number(e.dataTransfer!.getData('id')), stage)
    said = answer.refused ?? ''   // the task stays where it was
  }
</script>

{#each stages as stage}
  <section ondragover={(e) => e.preventDefault()} ondrop={(e) => drop(e, stage)}>
    <h2>{stage}</h2>
    {#each $tasks.filter((t) => t.stage === stage) as task (task.id)}
      <Card {task} />
    {/each}
  </section>
{/each}
<p role="status">{said}</p>`
const pointer = first.replace(`function drop(e: DragEvent, stage: typeof stages[number]) {
    const answer = moveTask(Number(e.dataTransfer!.getData('id')), stage)`, `// No library: pointer events, so a finger works as well as a mouse.
  function drop(e: PointerEvent, id: number) {
    const stage = stageUnder(e.clientX, e.clientY)
    const answer = moveTask(id, stage)`).replace(` ondragover={(e) => e.preventDefault()} ondrop={(e) => drop(e, stage)}`, ` data-stage={stage}`).replace('<Card {task} />', '<Card {task} ondrop={drop} />')
const edited = first.replace('<h2>{stage}</h2>', `<h2>{stage} <small>{count(stage)}</small></h2>   <!-- yours -->`)
const own = `<script lang="ts">
  // Board.svelte, by hand. The rules are still the ones in ./logic.
  import { tasks, moveTask } from './logic'
  import { columns } from '../our-design-system'
  let said = $state('')
</script>

<columns.Root onmove={(id, stage) => said = moveTask(id, stage).refused ?? ''}>
  {#each $tasks as task (task.id)}
    <columns.Item id={task.id} column={task.stage}>{task.title}</columns.Item>
  {/each}
</columns.Root>
<p role="status">{said}</p>`
const wrong = own.replace("onmove={(id, stage) => said = moveTask(id, stage).refused ?? ''}", 'onmove={(id, stage) => moveTask(id, stage)}').replace("  let said = $state('')\n", '').replace('\n<p role="status">{said}</p>', '')

const MUST = ['Every task is on it once, under its stage.', 'Dropping a task on a stage moves that task, and changes nothing else.', 'When a rule refuses, the task goes back and you’re told why.', 'Everything also works from a keyboard.']

/** What the script on the page works with. Everything in it that is HTML comes from ink, code or curly. */
export const how = () => ({
  parts: [
    { id: 'task', name: 'Tasks', file: 'logic/tasks.ts', by: 'Given', check: 'Proved', words: { en: 'Tasks have a title and somebody who does them. They’re planned, being done, or done.', es: 'Las tareas tienen un título y alguien que las hace. Están planeadas, en curso o hechas.', ja: 'タスクには題名と担当者がいて、予定・作業中・完了のどれかです。' },
      means: say('A task has a title and a stage of planned, doing or done and belongs to a person.'), must: ['Every task has one stage, and a person who exists.'] },
    { id: 'limit', name: 'The limit', file: 'logic/limit.ts', by: 'Given', check: 'Proved', words: { en: 'Nobody should juggle more than # at once.', es: 'Nadie debería llevar más de # a la vez.', ja: '一人が同時に抱えるのは#件までです。' },
      means: say('Refuse anything that leaves more than 3 tasks with stage equals doing per person.').replace('>3<', '>#<'), must: ['Nobody ever has more than # tasks in progress, whoever changes what.'] },
    { id: 'board', name: 'The board', file: 'page/Board.svelte', by: 'Your AI', check: 'Tried in a browser', words: { en: 'Show the tasks on a board, and let me drag them between stages.', es: 'Muestra las tareas en un tablero y déjame arrastrarlas entre fases.', ja: 'タスクをボードに並べて、ドラッグで段階を移せるようにしてください。' },
      means: '', must: MUST },
    { id: 'look', name: 'The look', file: 'page/look.css', by: 'Your AI', check: 'You looked', words: { en: 'It should feel calm.', es: 'Debe transmitir calma.', ja: '落ち着いた雰囲気にしてください。' },
      means: '', must: ['All text can be read, by day and by night.', '“Calm” can’t be checked. You’re shown it, and you decide.'] },
    { id: 'keep', name: 'Keeping it', file: 'data/schema.sql', by: 'Given', check: 'Tried on a real one', words: { en: 'Don’t lose anything.', es: 'Que no se pierda nada.', ja: '何も失わないようにしてください。' },
      means: say('Keep everything in SQLite.').replace('SQLite', '~'), must: ['What was saved is there after a restart.', 'Two people at once don’t undo each other’s work.'] },
  ],
  levels: [
    { name: 'Just say it', by: 'Your AI', tech: [], more: [], code: code(first, 'svelte'), did: [['bad', 'First try: refused. Ana has three tasks in progress. You drop a fourth there. The rule says no, but the board already shows it there.'], ['good', 'Second try: does all that it must.']] },
    { name: 'Say how', by: 'Your AI, your way', tech: ['Build the board with Svelte.', 'Drag without a library.', 'Make everything you can touch at least 44 pixels.'], more: ['It loads no library for dragging.', 'Whatever you can touch is at least 44 pixels.'], code: code(pointer, 'svelte'), did: [['bad', 'First try: refused. The “Move” button is 32 pixels high.'], ['good', 'Second try: does all that it must, and what you asked for.']] },
    { name: 'Edit what it wrote', by: 'Your AI and you', tech: ['# You changed one line in page/Board.svelte.'], more: [], code: code(edited, 'svelte'), did: [['good', 'Your edit was checked like any other code. It’s yours now, so nothing writes over it.']] },
    { name: 'Write it yourself', by: 'You', tech: ['Build the board with Board.svelte.'], more: [], code: code(own, 'svelte'), did: [['good', 'No AI was asked. Your file does all that it must.']] },
    { name: 'Write it, with a mistake', by: 'You', tech: ['Build the board with Board.svelte.'], more: [], code: code(wrong, 'svelte'), did: [['bad', 'Refused. Ana has three tasks in progress. You drop a fourth there. It goes back, and nobody is told why.']], wrong: true },
  ].map(({ wrong, ...l }) => ({ ...l, wrong: !!wrong, tries: l.did.length > 1 ? 1 : 0, tech: l.tech.map((t) => (t.startsWith('#') ? `<span class="rem">${curly(t.slice(2))}</span>` : say(t))) })),
})

export type How = ReturnType<typeof how>
