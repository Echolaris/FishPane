import { describe, expect, it } from 'vitest'
import {
  DEFAULT_APPEARANCE,
  DEFAULT_NAVIGATION,
  fontFamilyValue,
  mergeAppearance,
  normalizeAppearance,
  normalizeAppearanceOverrides,
  normalizeNavigation,
  resolveTheme,
} from '../../src/shared/configuration'

describe('configuration', () => {
  it('clamps and normalizes appearance values', () => {
    const result = normalizeAppearance({
      theme: 'night',
      fontSize: 200,
      lineHeight: 0.5,
      letterSpacing: 5,
      paragraphSpacing: -2,
      readingWidth: 100,
      pageMargin: 500,
      textAlign: 'justify',
      customBackground: '#abc',
      customForeground: 'not-a-color',
    })
    expect(result.theme).toBe('night')
    expect(result.fontSize).toBe(48)
    expect(result.lineHeight).toBe(1.2)
    expect(result.letterSpacing).toBe(0.3)
    expect(result.paragraphSpacing).toBe(0)
    expect(result.readingWidth).toBe(320)
    expect(result.pageMargin).toBe(120)
    expect(result.textAlign).toBe('justify')
    expect(result.customBackground).toBe('#abc')
    expect(result.customForeground).toBe(DEFAULT_APPEARANCE.customForeground)
    expect(normalizeAppearance({ showPercent: false, showChapterPercent: 'yes', showPageNumber: false })).toMatchObject({
      showPercent: false,
      showChapterPercent: true,
      showPageNumber: false,
    })
  })

  it('falls back on unknown values', () => {
    const result = normalizeAppearance({ theme: 'unknown', fontFamily: 'comic', textAlign: 'top' })
    expect(result.theme).toBe(DEFAULT_APPEARANCE.theme)
    expect(result.fontFamily).toBe(DEFAULT_APPEARANCE.fontFamily)
    expect(result.textAlign).toBe(DEFAULT_APPEARANCE.textAlign)
  })

  it('merges partial overrides without mutating global settings', () => {
    const global = normalizeAppearance({ theme: 'paper', fontSize: 20 })
    const merged = mergeAppearance(global, { fontSize: 26, theme: 'sepia' })
    expect(merged.fontSize).toBe(26)
    expect(merged.theme).toBe('sepia')
    expect(merged.lineHeight).toBe(global.lineHeight)
    expect(global.fontSize).toBe(20)
  })

  it('drops undefined overrides and normalizes present values', () => {
    expect(normalizeAppearanceOverrides(null)).toEqual({})
    expect(normalizeAppearanceOverrides({ fontSize: 1000, theme: undefined, pageMargin: 10 })).toEqual({
      fontSize: 48,
      pageMargin: 10,
    })
  })

  it('normalizes navigation settings', () => {
    expect(normalizeNavigation({ wheel: false, wheelDirection: 'sideways', wheelThreshold: 1, wheelCooldownMs: 99999, clickZones: false })).toEqual({
      wheel: false,
      wheelDirection: 'down',
      wheelThreshold: 20,
      wheelCooldownMs: 2000,
      clickZones: false,
    })
    expect(normalizeNavigation(undefined)).toEqual(DEFAULT_NAVIGATION)
  })

  it('resolves theme colors and font stacks', () => {
    expect(resolveTheme({ ...DEFAULT_APPEARANCE, theme: 'paper' }).background).toBe('#fdfbf7')
    expect(resolveTheme({ ...DEFAULT_APPEARANCE, theme: 'custom', customBackground: '#112233', customForeground: '#ffffff' }).background).toBe('#112233')
    expect(fontFamilyValue({ ...DEFAULT_APPEARANCE, fontFamily: 'custom', customFontFamily: 'My Font' })).toContain('"My Font"')
    expect(fontFamilyValue({ ...DEFAULT_APPEARANCE, fontFamily: 'serif' })).toContain('Georgia')
    expect(fontFamilyValue({ ...DEFAULT_APPEARANCE, fontFamily: 'kai' })).toContain('LXGW WenKai')
    expect(fontFamilyValue({ ...DEFAULT_APPEARANCE, fontFamily: 'kai' })).toContain('KaiTi')
    expect(fontFamilyValue({ ...DEFAULT_APPEARANCE, fontFamily: 'fangsong' })).toContain('FangSong')
    expect(fontFamilyValue({ ...DEFAULT_APPEARANCE, fontFamily: 'serif' })).toContain('Source Han Serif SC')
    expect(fontFamilyValue({ ...DEFAULT_APPEARANCE, fontFamily: 'mono' })).toContain('JetBrains Mono')
    expect(normalizeAppearance({ fontFamily: 'kai' }).fontFamily).toBe('kai')
    expect(normalizeAppearance({ fontFamily: 'comic' }).fontFamily).toBe(DEFAULT_APPEARANCE.fontFamily)
  })
})
