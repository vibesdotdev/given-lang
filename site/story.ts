// The way `given check` found to break the sheet, step by step, drawn: a workshop with its places, and who has one.

type Workshop = { places: number; people: number; gone?: boolean }

/** Every step as a picture with a line under it. A step it doesn't know stops the site from being made, so nothing is left out. */
export function story(steps: string[]): { title: string; frames: string } {
  const workshops = new Map<string, Workshop>()
  const frames: string[] = []
  let title = '', kept = false
  steps.forEach((step, i) => {
    const added = /^workshop (\d+) is added(?: \(places (\d+)\))?$/.exec(step)
    const joined = /^signup \d+ is added \(belongs to workshop (\d+)\)$/.exec(step)
    const cut = /^workshop (\d+)'s places becomes (\d+)$/.exec(step)
    const gone = /^workshop (\d+) is removed$/.exec(step)
    const last = i === steps.length - 1
    if (added) { workshops.set(added[1]!, { places: Number(added[2] ?? 1), people: 0 }); frames.push(frame(workshops, `A workshop has ${count(Number(added[2] ?? 1))}.`)) }
    else if (joined) { const w = workshops.get(joined[1]!)!; w.people++; frames.push(frame(workshops, w.people === 1 ? 'Someone signs up.' : 'Someone else signs up.')); title = 'A full workshop takes one more' }
    else if (cut) { workshops.get(cut[1]!)!.places = Number(cut[2]); frames.push(frame(workshops, `The workshop is cut to ${count(Number(cut[2]))}.`)); title = 'Someone signs up, then loses their place' }
    else if (gone) { workshops.get(gone[1]!)!.gone = true; frames.push(frame(workshops, 'The workshop is cancelled.')); title = 'Someone is signed up for nothing' }
    // What the sheet says to it once the rule is there.
    else if (/^workshop \d+'s places stays$/.test(step)) { frames.push(frame(workshops, 'Cutting it to 0 is refused.')); title = 'Nobody loses their place'; kept = true }
    else if (!last || !step.startsWith('Now there is')) throw new Error(`a step that can't be drawn: ${step}`)
  })
  if (!title) throw new Error(`a story that can't be told: ${steps.join(' ')}`)
  return { title, frames: `<ol class="story">${frames.map((x, i) => `<li${i < frames.length - 1 ? '' : kept ? ' class="kept"' : ' class="end"'}>${x}</li>`).join('')}</ol>` }
}

const count = (n: number) => (n === 1 ? '1 place' : `${n} places`)
const PERSON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="4"/><path d="M4 21a8 8 0 0 1 16 0z"/></svg>'

const frame = (workshops: Map<string, Workshop>, line: string) => `<div class="scene" aria-hidden="true">${[...workshops.values()].map(drawn).join('')}</div><p>${line}</p>`

/** A card with a spot for each place, and whoever has none under it. */
function drawn({ places, people, gone }: Workshop): string {
  const seats = gone ? 0 : places, seated = Math.min(seats, people)
  const spots = Array.from({ length: seats }, (_, i) => `<i${i < seated ? ' class="taken"' : ''}>${i < seated ? PERSON : ''}</i>`).join('')
  return `<div class="card${gone ? ' gone' : ''}"><b>Workshop</b><small>${gone ? 'cancelled' : count(places)}</small><div class="spots">${spots}</div></div>${people > seated ? `<div class="lost">${`<i>${PERSON}</i>`.repeat(people - seated)}</div>` : ''}`
}
