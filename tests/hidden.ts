// Which names in a file hide another of the same name. With "(other) => other.id === other.id" the one that was meant can't be reached any
// more, and neither TypeScript nor Svelte says a word about it.
import { parse } from 'svelte/compiler'

type Node = { type: string; [key: string]: any }
const isNode = (x: any): x is Node => !!x && typeof x === 'object' && typeof x.type === 'string'

/** The names in "x", "{ x, y: z }", "[x]", "x = 1" and "...x". */
function names(p: Node | null): string[] {
  if (!p) return []
  switch (p.type) {
    case 'Identifier': return [p.name]
    case 'ObjectPattern': return p.properties.flatMap((x: Node) => names(x.type === 'Property' ? x.value : x.argument))
    case 'ArrayPattern': return p.elements.flatMap(names)
    case 'AssignmentPattern': return names(p.left)
    case 'RestElement': return names(p.argument)
    default: return []
  }
}
/** What a list of statements makes, for all of it. */
const made = (body: Node[]): string[] => body.flatMap((s) => {
  const x: Node = s.type.startsWith('Export') && s.declaration ? s.declaration : s
  if (x.type === 'ImportDeclaration') return x.specifiers.map((i: Node) => i.local.name)
  if (x.type === 'VariableDeclaration') return x.declarations.flatMap((d: Node) => names(d.id))
  return (x.type === 'FunctionDeclaration' || x.type === 'ClassDeclaration') && x.id ? [x.id.name] : []
})

export function hidden(path: string, text: string): string[] {
  const root = parse(path.endsWith('.svelte') ? text : `<script lang="ts">\n${text.replaceAll('</script', '<\\/script')}\n</script>`, { modern: true }) as unknown as Node
  const out: string[] = []
  const walk = (x: any, seen: Set<string>): void => {
    if (Array.isArray(x)) { for (const y of x) walk(y, seen); return }
    if (!x || typeof x !== 'object') return
    let here = seen
    const add = (all: string[]) => {
      for (const n of all) if (seen.has(n)) out.push(`${path}: ${n}`)
      here = new Set([...here, ...all])
    }
    // Nobody means "line" itself where "const line = view(lines, (line) => …)" is still making it.
    if (x.type === 'VariableDeclarator') { walk(x.init, new Set([...seen].filter((n) => !names(x.id).includes(n)))); return }
    if (isNode(x)) {
      if (/Function/.test(x.type) && x.params) add(x.params.flatMap(names))
      else if (x.type === 'Program' || x.type === 'BlockStatement') add(made(x.body))
      else if (x.type === 'EachBlock') { walk(x.expression, seen); add([...names(x.context), ...(x.index ? [x.index] : [])]) }
      else if (x.type === 'SnippetBlock') add(x.parameters.flatMap(names))
      else if (x.type === 'CatchClause') add(names(x.param))
      else if (/^For/.test(x.type)) { const d = x.left ?? x.init; if (d?.type === 'VariableDeclaration') add(made([d])) }
    }
    for (const [k, y] of Object.entries(x)) if (k !== 'metadata' && k !== 'parent') walk(y, here)
  }
  const top = new Set([root.instance, root.module].flatMap((s: Node | null) => (s ? made(s.content.body) : [])))
  for (const s of [root.module, root.instance]) if (s) for (const y of s.content.body) walk(y, top)
  walk(root.fragment, top)
  return out
}
