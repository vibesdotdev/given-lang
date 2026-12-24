// A small service that speaks JSON over HTTP, as somebody else would have made it: it hands out UUIDs, wants a key, gives everything an
// ETag, and has pages. It runs by itself, because a program that waits for a source can't answer it too. POST /_ makes it misbehave.
type Row = Record<string, unknown> & { id: string }
const tables: Record<string, Row[]> = {}
const answered = new Map<string, { status: number; body: string }>()
let how: { key?: string; status?: number; slow?: boolean; lose?: boolean; odd?: Row[]; to?: string; elsewhere?: string; empty?: boolean; loose?: boolean } = {}
const seen: string[] = []
let told = Promise.withResolvers<void>()
const tag = (x: unknown) => `"${Bun.hash(JSON.stringify(x)).toString(36)}"`

const server = Bun.serve({
  port: 0, hostname: '127.0.0.1', idleTimeout: 60,
  async fetch(req) {
    const url = new URL(req.url)
    const [, name = '', id = ''] = url.pathname.split('/')
    if (name === '_') {
      const { set, ...next } = (await req.json()) as typeof how & { set?: Record<string, Row[]> }
      how = next
      told.resolve()
      told = Promise.withResolvers()
      Object.assign(tables, set)
      return Response.json({ tables, seen: seen.splice(0) })
    }
    const said = req.headers.get('authorization')
    seen.push(`${req.method} ${url.pathname} ${said ?? 'no key'}`)
    if (name === 'elsewhere') return Response.json(tables.users ?? [])
    if (how.slow) await told.promise // until it is told something else
    if (how.status) return new Response(`I was told ${said}`, { status: how.status })
    if (how.key && said !== `Bearer ${how.key}`) return new Response(`No: ${said}`, { status: 401 })
    if (how.elsewhere) return Response.redirect(how.elsewhere, 302)
    const rows = (tables[name] ??= [])
    if (req.method === 'GET' && !id) {
      if (how.empty) return Response.json([])
      if (how.odd) return Response.json([...rows, ...how.odd])
      const at = Number(url.searchParams.get('from') ?? 0)
      const headers: Record<string, string> = { ETag: tag(rows) }
      if (req.headers.get('if-none-match') === headers.ETag) return new Response(null, { status: 304 })
      if (rows.length > at + 5) headers.Link = `</${name}?from=${at + 5}>; rel="next"`
      return Response.json(rows.slice(at, at + 5), { headers })
    }
    const at = rows.findIndex((r) => r.id === id)
    if (id && at < 0) return new Response('There is no such thing', { status: 404 })
    if (req.method === 'GET') return Response.json(rows[at], how.loose ? {} : { headers: { ETag: tag(rows[at]) } })
    const key = req.headers.get('idempotency-key')!
    const again = answered.get(key)
    if (again) return new Response(again.body, { status: again.status })
    const body = req.method === 'DELETE' ? {} : ((await req.json()) as Record<string, unknown>)
    if (body.full_name === 'nobody') return new Response('A name can not be nobody', { status: 422 })
    if (id && req.headers.get('if-match') !== tag(rows[at])) return new Response('Too late', { status: 412 })
    let now: Row
    if (req.method === 'POST') rows.push((now = { id: crypto.randomUUID(), ...body }))
    else if (req.method === 'PATCH') now = rows[at] = { ...rows[at]!, ...body }
    else [now] = rows.splice(at, 1) as [Row]
    const reply = { status: req.method === 'POST' ? 201 : 200, body: JSON.stringify(now) }
    answered.set(key, reply)
    if (how.lose) { how.lose = false; return new Response('Nothing came back in time', { status: 504 }) } // it is kept, and what stands between them doesn't know
    return new Response(reply.body, { status: reply.status })
  },
})
console.log(server.port)
