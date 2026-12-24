export type FishPaneErrorCode =
  | 'FILE_MISSING'
  | 'FILE_UNREADABLE'
  | 'EPUB_INVALID'
  | 'EPUB_DRM'
  | 'PDF_INVALID'
  | 'PDF_PASSWORD'
  | 'TXT_DECODE'
  | 'MD_RENDER'
  | 'BOOK_EMPTY'

export const ERROR_MESSAGES: Record<FishPaneErrorCode, { en: string; 'zh-CN': string }> = {
  FILE_MISSING: {
    en: 'The book file could not be found. It may have been moved or deleted.',
    'zh-CN': '找不到这本书的文件，可能已被移动或删除。',
  },
  FILE_UNREADABLE: {
    en: 'The file could not be read. Check its permissions and try again.',
    'zh-CN': '无法读取文件，请检查访问权限后重试。',
  },
  EPUB_INVALID: {
    en: 'This EPUB could not be parsed. It may be damaged or not a valid EPUB file.',
    'zh-CN': '无法解析这个 EPUB，文件可能损坏或不是有效的 EPUB。',
  },
  EPUB_DRM: {
    en: 'This EPUB is encrypted or DRM-protected and cannot be opened.',
    'zh-CN': '这本书受加密或 DRM 保护，无法打开。',
  },
  PDF_INVALID: {
    en: 'This PDF could not be parsed. It may be damaged.',
    'zh-CN': '无法解析这个 PDF，文件可能损坏。',
  },
  PDF_PASSWORD: {
    en: 'This PDF is password-protected and cannot be opened.',
    'zh-CN': '这个 PDF 受密码保护，无法打开。',
  },
  TXT_DECODE: {
    en: 'This TXT file could not be decoded with the selected encoding.',
    'zh-CN': '无法用当前编码解码这个 TXT 文件。',
  },
  MD_RENDER: {
    en: 'This Markdown document could not be rendered.',
    'zh-CN': '无法渲染这个 Markdown 文档。',
  },
  BOOK_EMPTY: {
    en: 'This book has no readable content.',
    'zh-CN': '这本书没有可阅读的内容。',
  },
}
