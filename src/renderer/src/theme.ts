import { isHexColor } from '../../shared/auth'

export const DEFAULT_THEME_COLOR = '#f7f6f1'
export const DEFAULT_ACCENT_COLOR = '#3a88e0'

type Rgb = readonly [number, number, number]

const BLACK: Rgb = [0, 0, 0]
const WHITE: Rgb = [255, 255, 255]
const DANGER: Rgb = [185, 74, 72]
const MIN_WHITE_ON_ACCENT = 3.5

function parseHex(hex: string): Rgb {
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16)
  ]
}

function toHex([r, g, b]: Rgb): string {
  const channel = (value: number): string =>
    Math.round(Math.min(255, Math.max(0, value)))
      .toString(16)
      .padStart(2, '0')
  return `#${channel(r)}${channel(g)}${channel(b)}`
}

function mix(from: Rgb, to: Rgb, amount: number): Rgb {
  return [
    from[0] + (to[0] - from[0]) * amount,
    from[1] + (to[1] - from[1]) * amount,
    from[2] + (to[2] - from[2]) * amount
  ]
}

function luminance([r, g, b]: Rgb): number {
  const linear = (value: number): number => {
    const scaled = value / 255
    return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
}

function contrastRatio(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

// Verschiebt die Farbe schrittweise zu Schwarz oder Weiß (je nachdem, was zum Hintergrund
// stärker kontrastiert), bis das gewünschte Kontrastverhältnis erreicht ist.
function ensureContrast(color: Rgb, background: Rgb, minimum: number): Rgb {
  if (contrastRatio(color, background) >= minimum) return color
  const target =
    contrastRatio(WHITE, background) >= contrastRatio(BLACK, background) ? WHITE : BLACK
  for (let step = 1; step <= 20; step++) {
    const candidate = mix(color, target, step / 20)
    if (contrastRatio(candidate, background) >= minimum) return candidate
  }
  return target
}

function rgba([r, g, b]: Rgb, alpha: number): string {
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${alpha})`
}

export function isDarkColor(hex: string): boolean {
  return contrastRatio(WHITE, parseHex(hex)) > contrastRatio(BLACK, parseHex(hex))
}

export function contrastBetween(firstHex: string, secondHex: string): number {
  return contrastRatio(parseHex(firstHex), parseHex(secondHex))
}

function buildTokens(themeColor: string, accentColor: string): Record<string, string> {
  const theme = parseHex(themeColor)
  const accent = parseHex(accentColor)
  const dark = isDarkColor(themeColor)
  const shade = dark ? WHITE : BLACK

  const raised = dark ? mix(theme, WHITE, 0.06) : mix(theme, WHITE, 0.6)
  const sidebar = dark ? mix(theme, BLACK, 0.25) : mix(theme, BLACK, 0.04)
  const muted = mix(theme, shade, dark ? 0.04 : 0.03)
  const hover = mix(theme, shade, dark ? 0.1 : 0.07)

  const primary = mix(theme, dark ? WHITE : BLACK, 0.9)
  const secondary = ensureContrast(mix(theme, shade, dark ? 0.62 : 0.55), raised, 4.5)
  const mutedText = ensureContrast(mix(theme, shade, dark ? 0.48 : 0.42), raised, 3)

  const accentHover = mix(accent, dark ? WHITE : BLACK, 0.15)
  const accentSoft = mix(theme, accent, dark ? 0.24 : 0.14)
  const accentText = ensureContrast(accent, raised, 4.5)
  // Weiß bleibt Schriftfarbe, solange der Kontrast mindestens 3,5 beträgt. Das hält den
  // Standardakzent (3,6) bei weißer Schrift und kippt erst bei wirklich hellen Akzenten.
  const accentContrast = contrastRatio(WHITE, accent) >= MIN_WHITE_ON_ACCENT ? WHITE : BLACK

  const danger = ensureContrast(DANGER, raised, 3)
  const dangerContrast = contrastRatio(WHITE, danger) >= MIN_WHITE_ON_ACCENT ? WHITE : BLACK

  return {
    'color-scheme': dark ? 'dark' : 'light',
    '--surface-canvas': toHex(theme),
    '--surface-sidebar': toHex(sidebar),
    '--surface-raised': toHex(raised),
    '--surface-card': toHex(raised),
    '--surface-muted': toHex(muted),
    '--surface-hover': toHex(hover),
    '--border-subtle': toHex(mix(theme, shade, dark ? 0.1 : 0.08)),
    '--border-default': toHex(mix(theme, shade, dark ? 0.17 : 0.13)),
    '--border-strong': toHex(mix(theme, shade, dark ? 0.3 : 0.25)),
    '--text-primary': toHex(primary),
    '--text-secondary': toHex(secondary),
    '--text-muted': toHex(mutedText),
    '--accent': toHex(accent),
    '--accent-hover': toHex(accentHover),
    '--accent-soft': toHex(accentSoft),
    '--accent-text': toHex(accentText),
    '--accent-contrast': toHex(accentContrast),
    '--focus-ring': rgba(accent, 0.35),
    '--danger': toHex(danger),
    '--danger-contrast': toHex(dangerContrast),
    '--danger-soft': toHex(mix(theme, danger, dark ? 0.2 : 0.12))
  }
}

export function applyTheme(themeColor: string, accentColor: string): void {
  const tokens = buildTokens(
    isHexColor(themeColor) ? themeColor : DEFAULT_THEME_COLOR,
    isHexColor(accentColor) ? accentColor : DEFAULT_ACCENT_COLOR
  )
  const root = document.documentElement
  for (const [name, value] of Object.entries(tokens)) {
    root.style.setProperty(name, value)
  }
}

export function resetTheme(): void {
  const root = document.documentElement
  for (const name of Object.keys(buildTokens(DEFAULT_THEME_COLOR, DEFAULT_ACCENT_COLOR))) {
    root.style.removeProperty(name)
  }
}
