import * as fs from 'node:fs/promises'
import * as vscode from 'vscode'
import type { BookDescriptor } from '../../shared/bookTypes'
import { isSupportedBookPath } from '../../shared/format'
import { describeBook, describeBookSync, describeMissingBook } from './scan'

const MAX_DEPTH = 6
const MAX_BOOKS = 2000
const SKIPPED_DIRS = new Set(['node_modules', '__pycache__'])

async function walkFolder(folder: string, depth: number, result: string[], budget: { count: number }): Promise<void> {
  if (depth > MAX_DEPTH || budget.count >= MAX_BOOKS) return
  let entries
  try {
    entries = await fs.readdir(folder, { withFileTypes: true })
  } catch {
    return
  }
  for (const entry of entries) {
    if (budget.count >= MAX_BOOKS) return
    if (entry.name.startsWith('.') || SKIPPED_DIRS.has(entry.name)) continue
    const fullPath = `${folder}/${entry.name}`
    if (entry.isDirectory()) {
      await walkFolder(fullPath, depth + 1, result, budget)
    } else if (entry.isFile() && isSupportedBookPath(entry.name)) {
      result.push(fullPath)
      budget.count += 1
    }
  }
}

export async function scanLibraryFolders(folders: string[]): Promise<BookDescriptor[]> {
  const paths: string[] = []
  const budget = { count: 0 }
  for (const folder of folders) {
    await walkFolder(folder, 0, paths, budget)
  }
  const books: BookDescriptor[] = []
  for (const filePath of paths) {
    try {
      const stat = await fs.stat(filePath)
      const book = describeBookSync(filePath, stat)
      if (book) books.push(book)
    } catch {
      // 忽略读取失败的文件
    }
  }
  return books
}

export async function scanLibraryAndImported(
  folders: string[],
  importedUris: string[],
): Promise<BookDescriptor[]> {
  const scanned = await scanLibraryFolders(folders)
  const imported: BookDescriptor[] = []
  for (const rawUri of importedUris) {
    try {
      const uri = vscode.Uri.parse(rawUri)
      const book = await describeBook(uri.fsPath)
      if (book) {
        imported.push(book)
        continue
      }
      const missing = describeMissingBook(uri.fsPath)
      if (missing) imported.push(missing)
    } catch {
      // 忽略损坏的 URI
    }
  }
  const byPath = new Map<string, BookDescriptor>()
  for (const book of [...imported, ...scanned]) {
    if (!byPath.has(book.path)) byPath.set(book.path, book)
  }
  return [...byPath.values()].sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }))
}
