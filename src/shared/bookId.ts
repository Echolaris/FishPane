export function stablePathHash(normalizedPath: string): string {
  // FNV-1a 32-bit，重复两次拼成稳定短 ID；仅用于本地书籍索引，不作安全用途。
  const hash = (input: string): string => {
    let value = 0x811c9dc5
    for (let index = 0; index < input.length; index += 1) {
      value ^= input.charCodeAt(index)
      value = Math.imul(value, 0x01000193)
      value >>>= 0
    }
    return value.toString(16).padStart(8, '0')
  }
  const first = hash(normalizedPath)
  const second = hash(`${normalizedPath}\u0000fishpane`)
  return `${first}${second}`
}
