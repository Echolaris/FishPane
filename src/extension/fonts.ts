import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

const POWERSHELL_FONT_SCRIPT =
  "[Console]::OutputEncoding = [Text.Encoding]::UTF8; Add-Type -AssemblyName System.Drawing; (New-Object System.Drawing.Text.InstalledFontCollection).Families | ForEach-Object { $_.Name }"

const JXA_FONT_SCRIPT = `ObjC.import('AppKit'); var a = $.NSFontManager.sharedFontManager.availableFontFamilies; var out = []; for (var i = 0; i < a.count; i++) out.push(ObjC.unwrap(a.objectAtIndex(i))); out.join('\\n');`

const WSL_POWERSHELL = '/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe'

async function run(command: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync(command, args, {
    timeout: 6000,
    maxBuffer: 8 * 1024 * 1024,
    windowsHide: true,
    encoding: 'utf8',
  })
  return stdout
}

function powershellPath(): string | undefined {
  if (process.platform === 'win32') return 'powershell.exe'
  if (process.platform === 'linux' && existsSync(WSL_POWERSHELL)) return WSL_POWERSHELL
  return undefined
}

function normalizeNames(values: string[]): string[] {
  const seen = new Set<string>()
  const names: string[] = []
  for (const value of values) {
    const trimmed = value.trim()
    if (!trimmed) continue
    const key = trimmed.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    names.push(trimmed)
  }
  return names.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })).slice(0, 5000)
}

function splitLines(text: string): string[] {
  return text.split(/\r?\n/)
}

function splitFamilies(text: string): string[] {
  return splitLines(text).flatMap((line) => line.split(','))
}

async function detectFonts(): Promise<string[]> {
  const powershell = powershellPath()
  if (powershell) {
    try {
      const output = await run(powershell, ['-NoProfile', '-NonInteractive', '-Command', POWERSHELL_FONT_SCRIPT])
      const names = normalizeNames(splitLines(output))
      if (names.length > 0) return names
    } catch {
      // 继续尝试其他方式
    }
  }
  if (process.platform === 'darwin') {
    try {
      const output = await run('/usr/bin/osascript', ['-l', 'JavaScript', '-e', JXA_FONT_SCRIPT])
      const names = normalizeNames(splitLines(output))
      if (names.length > 0) return names
    } catch {
      // 继续尝试 fc-list
    }
  }
  try {
    const output = await run('fc-list', [':', 'family'])
    return normalizeNames(splitFamilies(output))
  } catch {
    return []
  }
}

let cachedFonts: Promise<string[]> | undefined

export function listInstalledFonts(): Promise<string[]> {
  if (!cachedFonts) cachedFonts = detectFonts().catch(() => [])
  return cachedFonts
}
