import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const root = fileURLToPath(new URL('..', import.meta.url))
const viteBin = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url))
const esbuildScript = fileURLToPath(new URL('../esbuild.mjs', import.meta.url))

const steps = [
  [process.execPath, [viteBin, 'build']],
  [process.execPath, [esbuildScript]],
]

for (const [command, args] of steps) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: 'inherit',
  })
  if (result.status !== 0) process.exit(result.status ?? 1)
}
