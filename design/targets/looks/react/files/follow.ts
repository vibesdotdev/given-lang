import { useEffect, useState } from 'react'

/** What is in this now. The component is drawn anew each time that changes. */
export function follow<T>(of: { subscribe(run: (value: T) => void): () => void }): T {
  const [now, set] = useState<T>(() => { let first!: T; of.subscribe((x) => (first = x))(); return first })
  useEffect(() => of.subscribe(set), [of])
  return now
}
