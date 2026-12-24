import { isValidLocation, type BookLocation, type BookProgress } from './bookTypes'

export function normalizeProgress(location: unknown): BookLocation | undefined {
  if (!isValidLocation(location)) return undefined
  if (location.type === 'epub') {
    return { type: 'epub', cfi: location.cfi, fraction: Math.min(1, Math.max(0, location.fraction)) }
  }
  if (location.type === 'pdf') {
    return {
      type: 'pdf',
      page: Math.max(1, Math.round(location.page)),
      offset: Math.min(1, Math.max(0, location.offset)),
      fraction: Math.min(1, Math.max(0, location.fraction)),
    }
  }
  return {
    type: 'text',
    block: Math.max(0, Math.round(location.block)),
    offset: Math.max(0, location.offset),
    fraction: Math.min(1, Math.max(0, location.fraction)),
  }
}

export function locationEquals(a: BookLocation | undefined, b: BookLocation | undefined): boolean {
  if (!a || !b) return a === b
  return JSON.stringify(a) === JSON.stringify(b)
}

export function progressFraction(progress: BookProgress | undefined): number {
  if (!progress) return 0
  return Math.min(1, Math.max(0, progress.location.fraction))
}
