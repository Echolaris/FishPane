import * as path from 'node:path'
import * as vscode from 'vscode'
import { stablePathHash } from '../../shared/bookId'
import type { BookDescriptor } from '../../shared/bookTypes'
import { formatFromPath } from '../../shared/format'

export function normalizePath(filePath: string): string {
  const resolved = path.resolve(filePath)
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}

export function bookIdForPath(filePath: string): string {
  return stablePathHash(normalizePath(filePath))
}

export async function describeBook(filePath: string): Promise<BookDescriptor | undefined> {
  const resolved = path.resolve(filePath)
  const format = formatFromPath(resolved)
  if (!format) return undefined
  try {
    const stat = await vscode.workspace.fs.stat(vscode.Uri.file(resolved))
    if ((stat.type & vscode.FileType.File) === 0) return undefined
    const name = path.basename(resolved)
    const extension = path.extname(name)
    return {
      id: bookIdForPath(resolved),
      uri: vscode.Uri.file(resolved).toString(),
      path: resolved,
      name,
      title: extension ? name.slice(0, -extension.length) : name,
      format,
      size: stat.size,
      mtime: stat.mtime,
    }
  } catch {
    return undefined
  }
}

export function describeBookSync(filePath: string, stat: { size: number; mtimeMs: number }): BookDescriptor | undefined {
  const resolved = path.resolve(filePath)
  const format = formatFromPath(resolved)
  if (!format) return undefined
  const name = path.basename(resolved)
  const extension = path.extname(name)
  return {
    id: bookIdForPath(resolved),
    uri: vscode.Uri.file(resolved).toString(),
    path: resolved,
    name,
    title: extension ? name.slice(0, -extension.length) : name,
    format,
    size: stat.size,
    mtime: stat.mtimeMs,
  }
}

export function describeMissingBook(filePath: string): BookDescriptor | undefined {
  const resolved = path.resolve(filePath)
  const format = formatFromPath(resolved)
  if (!format) return undefined
  const name = path.basename(resolved)
  const extension = path.extname(name)
  return {
    id: bookIdForPath(resolved),
    uri: vscode.Uri.file(resolved).toString(),
    path: resolved,
    name,
    title: extension ? name.slice(0, -extension.length) : name,
    format,
    size: 0,
    mtime: 0,
    missing: true,
  }
}
