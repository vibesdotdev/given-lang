// The way `given check` found to break the sheet, step by step, drawn: workshops with their places, and who signed up.

type Workshop = { places: number; people: number; gone?: boolean }

/** Every step as a picture with a line under it. A step it doesn't know stops the site from being made, so nothing is left out. */
export function story(steps: string[]): { title: string; frames: string } {
  const workshops = new Map<string, Workshop>()
  const frames: string[] = []
  let title = ''
  steps.forEach((step, i) => {
    const added = /^workshop (\d+) is added(?: \(places (\d+)\))?$/.exec(step)
    const joined = /^signup \d+ is added \(belongs to workshop (\d+)\)$/.exec(step)
    const cut = /^workshop (\d+)'s places becomes (\d+)$/.exec(step)
    const gone = /^workshop (\d+) is removed$/.exec(step)
    const last = i === steps.length - 1
    if (added) { workshops.set(added[1]!, { places: Number(added[2] ?? 1), people: 0 }); frames.push(frame(workshops, `A workshop with ${count(Number(added[2] ?? 1))}.`)) }
    else if (joined) { const w = workshops.get(joined[1]!)!; w.people++; frames.push(frame(workshops, w.people === 1 ? 'Someone signs up.' : 'Someone else signs up.')); title = 'A full workshop takes one more' }
    else if (cut) { workshops.get(cut[1]!)!.places = Number(cut[2]); frames.push(frame(workshops, `The workshop is cut to ${count(Number(cut[2]))}.`)); title = 'Someone signed up, and then their place was gone' }
    // What the sheet says to it once the rule is there.
    else if (/^workshop \d+'s places stays$/.test(step)) { frames.push(frame(workshops, 'Cutting it to 0 places is refused.').replace('<li>', '<li class="kept">')); title = 'Nobody loses their place' }
    else if (gone) { workshops.get(gone[1]!)!.gone = true; frames.push(frame(workshops, 'The workshop is cancelled.')); title = 'Someone is signed up for a workshop that’s gone' }
    else if (!last || !step.startsWith('Now there is')) throw new Error(`a step that can't be drawn: ${step}`)
  })
  if (!title) throw new Error(`a story that can't be told: ${steps.join(' ')}`)
  return { title, frames: `<ol class="story">${frames.map((x, i) => (i === frames.length - 1 && !x.includes('class="kept"') ? x.replace('<li>', '<li class="end">') : x)).join('')}</ol>` }
}

const count = (n: number) => (n === 1 ? '1 place' : `${n} places`)

function frame(workshops: Map<string, Workshop>, line: string): string {
  return `<li><div class="scene">${[...workshops.values()].map(drawn).join('')}</div><p>${line}</p></li>`
}

/** A chair for each place, and people on them for as long as there are chairs. */
function drawn({ places, people, gone }: Workshop): string {
  const spots = Math.max(places, people, 1), wide = spots * 44 + 16
  const parts: string[] = [`<rect class="room${gone ? ' gone' : ''}" x="2" y="2" width="${wide - 4}" height="84"/>`]
  for (let i = 0; i < spots; i++) {
    const x = 8 + i * 44 + 22, chair = !gone && i < places
    if (chair) parts.push(`<path class="chair" d="M${x - 13} 40v36M${x - 13} 60h26v16"/>`)
    if (i < people) parts.push(`<g class="person${chair ? '' : ' stranded'}"><circle cx="${x}" cy="28" r="9"/><path d="M${x - 11} 60v-8a11 11 0 0 1 22 0v8z"/></g>`)
  }
  return `<svg viewBox="0 0 ${wide} 88" width="${wide}" height="88" aria-hidden="true">${parts.join('')}</svg>`
}
