// A network for tests that has only what a release and the website would have, as they are in this repository. It is a curl of our own, before the
// real one on the PATH. So what a person types is run as it stands, "given add svelte" too, and nothing real is asked.
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { given, program } from './given'

export type Network = { path: string; asked: () => string[]; unplug: () => void }
/** `other`: what a target is there instead, by its name. `programs`: with the program itself, packed, for install.sh. */
export function network(at: string, { other, programs }: { other?: (target: string) => string | undefined; programs?: true } = {}): Network {
  const released = join(at, 'released'), asked = join(at, 'asked'), bin = join(at, 'bin')
  for (const d of [released, bin]) mkdirSync(d, { recursive: true })
  for (const name of ['svelte', 'typescript']) { given(['pack', resolve('targets', name)], released); const text = other?.(name); if (text !== undefined) writeFileSync(join(released, `${name}.target.json`), text) }
  if (programs) {
    const name = `given-${process.platform === 'darwin' ? 'macos' : 'linux'}-${process.arch}.tar.gz`
    const p = Bun.spawnSync(['sh', '-c', `mkdir pack && cp '${program}' pack/given && tar czf ${name} -C pack given && rm -r pack && printf '%s  %s\\n' "$( (sha256sum < ${name} || shasum -a 256 < ${name}) 2>/dev/null | cut -d' ' -f1)" ${name} > SHA256SUMS`], { cwd: released })
    if (p.exitCode) throw new Error(p.stderr.toString())
  }
  writeFileSync(join(bin, 'curl'), `#!/bin/sh
for x; do
  case "$was" in -o) to=$x ;; esac
  case "$x" in -*O*) named=1 ;; http*) url=$x ;; esac
  was=$x
done
echo "$url" >> '${asked}'
[ -e '${released}' ] || { echo 'Could not resolve host' >&2; exit 6; }
case "$url" in
  https://github.com/vibesdotdev/given-lang/releases/*) from='${released}'/\${url##*/} ;;
  https://given.vibes.dev/*) from='${resolve('.')}'/\${url#https://given.vibes.dev/} ;;
esac
[ -f "$from" ] || { echo "404: $url" >&2; exit 22; }
if [ -n "$named" ]; then to=\${url##*/}; fi
if [ -n "$to" ]; then cat "$from" > "$to"; else cat "$from"; fi
`)
  chmodSync(join(bin, 'curl'), 0o755)
  return { path: `${bin}:${process.env.PATH}`, asked: () => (existsSync(asked) ? readFileSync(asked, 'utf8').trim().split('\n') : []), unplug: () => rmSync(released, { recursive: true }) }
}
