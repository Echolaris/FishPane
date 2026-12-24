declare module 'foliate-js/epub.js' {
  export interface EpubTocItem {
    label?: string
    href?: string
    subitems?: EpubTocItem[]
  }
  export interface EpubLoader {
    loadText(name: string): Promise<string | null>
    loadBlob(name: string): Promise<Blob | null>
    getSize(name: string): number
    sha1?: (input: string | Uint8Array) => Promise<Uint8Array>
  }
  export class EPUB {
    constructor(loader: EpubLoader)
    init(): Promise<this>
    sections: unknown[]
    toc?: EpubTocItem[]
    pageList?: EpubTocItem[]
    landmarks?: unknown[]
    metadata?: { title?: unknown; author?: unknown; language?: unknown }
    rendition?: { layout?: string; spread?: string }
    dir?: string
    transformTarget?: EventTarget
    destroy(): void
  }
}

declare module 'foliate-js/view.js' {}

declare module 'foliate-js/vendor/zip.js' {
  export interface ZipEntry {
    filename: string
    uncompressedSize?: number
    getData(writer: unknown): Promise<unknown>
  }
  export class BlobReader {
    constructor(blob: Blob)
  }
  export class TextWriter {}
  export class BlobWriter {
    constructor(type?: string)
  }
  export class ZipReader {
    constructor(reader: unknown)
    getEntries(): Promise<ZipEntry[]>
    close(): Promise<void>
  }
  export function configure(options: { useWebWorkers?: boolean }): void
}
