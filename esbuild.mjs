import { build } from 'esbuild'

const watch = process.argv.includes('--watch')

async function main() {
  const options = {
    entryPoints: ['src/extension/activate.ts'],
    outfile: 'dist/extension.js',
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node18',
    external: ['vscode'],
    sourcemap: watch ? 'inline' : false,
    minify: !watch,
    logLevel: 'info',
  }

  if (watch) {
    const context = await (await import('esbuild')).context(options)
    await context.watch()
  } else {
    await build(options)
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
