export type ThemeId = 'vscode' | 'paper' | 'sepia' | 'eye' | 'night' | 'custom'
export type FontFamilyId = 'system' | 'serif' | 'sans' | 'kai' | 'fangsong' | 'mono' | 'custom'
export type TextAlign = 'start' | 'justify' | 'center' | 'left' | 'right'
export type FlowMode = 'paginated' | 'scrolled'
export type WheelDirection = 'down' | 'up'

export interface AppearanceSettings {
  theme: ThemeId
  customBackground: string
  customForeground: string
  fontFamily: FontFamilyId
  customFontFamily: string
  fontSize: number
  lineHeight: number
  letterSpacing: number
  paragraphSpacing: number
  readingWidth: number
  pageMargin: number
  textAlign: TextAlign
  showPercent: boolean
  showChapterPercent: boolean
  showPageNumber: boolean
}

export interface NavigationSettings {
  wheel: boolean
  wheelDirection: WheelDirection
  wheelThreshold: number
  wheelCooldownMs: number
  clickZones: boolean
}

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  theme: 'vscode',
  customBackground: '#1e1e1e',
  customForeground: '#d4d4d4',
  fontFamily: 'system',
  customFontFamily: '',
  fontSize: 18,
  lineHeight: 1.8,
  letterSpacing: 0,
  paragraphSpacing: 0.8,
  readingWidth: 760,
  pageMargin: 24,
  textAlign: 'start',
  showPercent: true,
  showChapterPercent: true,
  showPageNumber: true,
}

export const DEFAULT_NAVIGATION: NavigationSettings = {
  wheel: true,
  wheelDirection: 'down',
  wheelThreshold: 80,
  wheelCooldownMs: 220,
  clickZones: true,
}

export const APPEARANCE_FIELDS: (keyof AppearanceSettings)[] = [
  'theme',
  'customBackground',
  'customForeground',
  'fontFamily',
  'customFontFamily',
  'fontSize',
  'lineHeight',
  'letterSpacing',
  'paragraphSpacing',
  'readingWidth',
  'pageMargin',
  'textAlign',
  'showPercent',
  'showChapterPercent',
  'showPageNumber',
]

const THEMES: ThemeId[] = ['vscode', 'paper', 'sepia', 'eye', 'night', 'custom']
const FONT_FAMILIES: FontFamilyId[] = ['system', 'serif', 'sans', 'kai', 'fangsong', 'mono', 'custom']
const ALIGNS: TextAlign[] = ['start', 'justify', 'center', 'left', 'right']

export const FONT_STACKS: Record<Exclude<FontFamilyId, 'custom'>, string> = {
  system:
    'var(--vscode-font-family), -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif',
  serif:
    '"Source Han Serif SC", "Noto Serif SC", "Noto Serif CJK SC", "Songti SC", SimSun, STSong, Georgia, serif',
  sans: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Source Han Sans SC", "Noto Sans SC", "Noto Sans CJK SC", "Segoe UI", sans-serif',
  kai: '"LXGW WenKai", "LXGW WenKai Screen", "Kaiti SC", STKaiti, KaiTi, "AR PL UKai CN", "Noto Serif CJK SC", serif',
  fangsong: '"STFangsong", FangSong, "FangSong_GB2312", "Songti SC", SimSun, serif',
  mono: 'var(--vscode-editor-font-family, "Cascadia Mono"), "JetBrains Mono", "Fira Code", "Sarasa Mono SC", Consolas, "PingFang SC", "Microsoft YaHei", monospace',
}

export interface ThemeColors {
  background: string
  foreground: string
  surface: string
  border: string
  muted: string
  accent: string
  link: string
}

export function resolveTheme(settings: AppearanceSettings): ThemeColors {
  switch (settings.theme) {
    case 'paper':
      return {
        background: '#fdfbf7',
        foreground: '#3b342c',
        surface: '#f7f2e8',
        border: '#ddd3c0',
        muted: '#7c6f5c',
        accent: '#b45309',
        link: '#1d4ed8',
      }
    case 'sepia':
      return {
        background: '#f4ecd8',
        foreground: '#5b4636',
        surface: '#eee2c8',
        border: '#d3c2a4',
        muted: '#84705a',
        accent: '#9a5b13',
        link: '#1d4ed8',
      }
    case 'eye':
      return {
        background: '#c7edcc',
        foreground: '#2b4c2b',
        surface: '#b8e0be',
        border: '#95c39c',
        muted: '#4f6b4f',
        accent: '#2f7d4a',
        link: '#14532d',
      }
    case 'night':
      return {
        background: '#0f1115',
        foreground: '#c9ced6',
        surface: '#171a21',
        border: '#2b303a',
        muted: '#8b93a1',
        accent: '#e0a458',
        link: '#7cc4ff',
      }
    case 'custom':
      return {
        background: settings.customBackground,
        foreground: settings.customForeground,
        surface: settings.customBackground,
        border: 'color-mix(in srgb, currentColor 18%, transparent)',
        muted: 'color-mix(in srgb, currentColor 62%, transparent)',
        accent: '#d97706',
        link: '#2563eb',
      }
    case 'vscode':
    default:
      return {
        background: 'var(--vscode-editor-background)',
        foreground: 'var(--vscode-editor-foreground)',
        surface: 'var(--vscode-sideBar-background, var(--vscode-editor-background))',
        border: 'var(--vscode-widget-border, var(--vscode-panel-border, transparent))',
        muted: 'var(--vscode-descriptionForeground)',
        accent: 'var(--vscode-textLink-foreground)',
        link: 'var(--vscode-textLink-foreground)',
      }
  }
}

export function fontFamilyValue(settings: AppearanceSettings): string {
  if (settings.fontFamily === 'custom' && settings.customFontFamily.trim()) {
    return `"${settings.customFontFamily.replace(/["\\]/g, '')}", var(--vscode-font-family, system-ui), "Microsoft YaHei", sans-serif`
  }
  return FONT_STACKS[settings.fontFamily === 'custom' ? 'system' : settings.fontFamily]
}

function clamp(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, value))
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function asColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback
  const trimmed = value.trim()
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(trimmed)) return trimmed
  return fallback
}

function asString(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value.slice(0, 200) : fallback
}

function normalizeAppearanceField<K extends keyof AppearanceSettings>(
  key: K,
  value: unknown,
  fallback: AppearanceSettings[K],
): AppearanceSettings[K] {
  switch (key) {
    case 'theme':
      return (THEMES.includes(value as ThemeId) ? value : fallback) as AppearanceSettings[K]
    case 'fontFamily':
      return (FONT_FAMILIES.includes(value as FontFamilyId) ? value : fallback) as AppearanceSettings[K]
    case 'textAlign':
      return (ALIGNS.includes(value as TextAlign) ? value : fallback) as AppearanceSettings[K]
    case 'customBackground':
    case 'customForeground':
      return asColor(value, fallback as string) as AppearanceSettings[K]
    case 'customFontFamily':
      return asString(value, fallback as string) as AppearanceSettings[K]
    case 'showPercent':
    case 'showChapterPercent':
    case 'showPageNumber':
      return (typeof value === 'boolean' ? value : fallback) as AppearanceSettings[K]
    case 'fontSize':
      return clamp(asNumber(value, fallback as number), 10, 48, fallback as number) as AppearanceSettings[K]
    case 'lineHeight':
      return Math.round(clamp(asNumber(value, fallback as number), 1.2, 2.6, fallback as number) * 100) / 100 as AppearanceSettings[K]
    case 'letterSpacing':
      return Math.round(clamp(asNumber(value, fallback as number), -0.05, 0.3, fallback as number) * 100) / 100 as AppearanceSettings[K]
    case 'paragraphSpacing':
      return Math.round(clamp(asNumber(value, fallback as number), 0, 3, fallback as number) * 100) / 100 as AppearanceSettings[K]
    case 'readingWidth':
      return Math.round(clamp(asNumber(value, fallback as number), 320, 1400, fallback as number)) as AppearanceSettings[K]
    case 'pageMargin':
      return Math.round(clamp(asNumber(value, fallback as number), 0, 120, fallback as number)) as AppearanceSettings[K]
    default:
      return fallback
  }
}

export function normalizeAppearance(input: unknown, base: AppearanceSettings = DEFAULT_APPEARANCE): AppearanceSettings {
  const source = input && typeof input === 'object' ? (input as Record<string, unknown>) : {}
  const result = { ...base }
  for (const key of APPEARANCE_FIELDS) {
    if (source[key] !== undefined) {
      ;(result as Record<string, unknown>)[key] = normalizeAppearanceField(key, source[key], base[key])
    }
  }
  return result
}

export function normalizeAppearanceOverrides(input: unknown): Partial<AppearanceSettings> {
  if (!input || typeof input !== 'object') return {}
  const source = input as Record<string, unknown>
  const result: Partial<AppearanceSettings> = {}
  for (const key of APPEARANCE_FIELDS) {
    if (source[key] === undefined) continue
    const fallback = DEFAULT_APPEARANCE[key]
    const normalized = normalizeAppearanceField(key, source[key], fallback)
    ;(result as Record<string, unknown>)[key] = normalized
  }
  return result
}

export function mergeAppearance(
  globalSettings: AppearanceSettings,
  overrides: Partial<AppearanceSettings> | undefined,
): AppearanceSettings {
  if (!overrides) return { ...globalSettings }
  return { ...globalSettings, ...normalizeAppearanceOverrides(overrides) }
}

export function normalizeNavigation(input: unknown): NavigationSettings {
  const source = input && typeof input === 'object' ? (input as Record<string, unknown>) : {}
  return {
    wheel: typeof source.wheel === 'boolean' ? source.wheel : DEFAULT_NAVIGATION.wheel,
    wheelDirection: source.wheelDirection === 'up' ? 'up' : 'down',
    wheelThreshold: Math.round(clamp(asNumber(source.wheelThreshold, DEFAULT_NAVIGATION.wheelThreshold), 20, 400, DEFAULT_NAVIGATION.wheelThreshold)),
    wheelCooldownMs: Math.round(clamp(asNumber(source.wheelCooldownMs, DEFAULT_NAVIGATION.wheelCooldownMs), 0, 2000, DEFAULT_NAVIGATION.wheelCooldownMs)),
    clickZones: typeof source.clickZones === 'boolean' ? source.clickZones : DEFAULT_NAVIGATION.clickZones,
  }
}
