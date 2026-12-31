// The way to a running studio, for the page that it serves itself and for a window in another program.
import type { State } from '../host/state.ts'

export interface Link {
  ask(what: string, o?: unknown): Promise<string>
  query<T = Record<string, unknown>>(what: string, o?: unknown): Promise<{ data?: T; why?: string }>
  shot(of: string): Promise<string>
  close(): void
}

/** The address as given-studio shows it, with the secret after the #. Only ever on this computer: what is typed in the panel becomes code there. */
export function readAddress(s: string): { origin: string; secret: string } | null {
  const u = URL.canParse(s.trim()) ? new URL(s.trim()) : null
  return u && u.protocol === 'http:' && u.hostname === '127.0.0.1' && u.port && u.hash.length > 20 ? { origin: u.origin, secret: u.hash.slice(1) } : null
}

/** `news` gets everything the studio knows, every time something is different. `lost` says why there is nothing: null when there is again. */
export function connect(address: { origin: string; secret: string }, news: (s: State) => void, lost: (why: 'old' | 'away' | null) => void): Link {
  const headers = { authorization: `Bearer ${address.secret}` }
  const gone = new AbortController()
  void (async () => {
    while (!gone.signal.aborted) {
      try {
        const r = await fetch(`${address.origin}/api/events`, { headers, signal: gone.signal })
        if (r.status === 401 || r.status === 403) return lost('old')
        if (!r.ok) throw new Error(String(r.status))
        lost(null)
        let held = ''
        for (const reader = r.body!.pipeThrough(new TextDecoderStream()).getReader(); ;) {
          const { done, value } = await reader.read()
          if (done) break
          const lines = (held + value).split('\n')
          held = lines.pop()!
          const last = lines.filter(Boolean).at(-1)
          if (last) news(JSON.parse(last))
        }
      } catch { /* it isn't there now */ }
      if (gone.signal.aborted) return
      lost('away')
      await new Promise((next) => setTimeout(next, 1000))
    }
  })()
  return {
    /** What went wrong, or nothing. */
    async ask(what, o = {}) {
      try {
        const r = await fetch(`${address.origin}/api/${what}`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(o) })
        return r.ok ? '' : ((await r.json()).why ?? 'That didn’t work.')
      } catch { return 'The studio doesn’t answer.' }
    },
    async query<T = Record<string, unknown>>(what: string, o = {}) {
      try {
        const r = await fetch(`${address.origin}/api/${what}`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(o) })
        const body = await r.json()
        return r.ok ? { data: body as T } : { why: body.why ?? 'That didn’t work.' }
      } catch { return { why: 'The studio doesn’t answer.' } }
    },
    async shot(of) {
      const r = await fetch(`${address.origin}/api/shot?of=${encodeURIComponent(of)}`, { headers })
      return r.ok ? URL.createObjectURL(await r.blob()) : ''
    },
    close: () => gone.abort(),
  }
}
