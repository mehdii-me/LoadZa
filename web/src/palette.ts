/**
 * Colour by delivery stop, not by SKU.
 *
 * Operationally the stop is what a loader needs at a glance. Technically,
 * boxes in a load touch at arbitrary pairings, so every pair of fills has to be
 * separable -- and only three hues clear that bar on this surface (validated:
 * worst all-pairs CVD dE 9.2, normal vision 24.0). Past three stops the hues
 * repeat and the lightness shifts; identity is carried by the legend and the
 * detail panel, never by hue alone.
 */

export const STOP_COLOURS = ['#594ae2', '#00bfa5', '#ff9800'] as const

export const SURFACE = '#f5f6fa'
export const SURFACE_DARK = '#1e293b'
export const INK = '#1e293b'
export const INK_SECONDARY = '#475569'
export const INK_MUTED = '#64748b'
export const HAIRLINE = '#cbd5e1'
export const GOOD = '#00c853'
export const CRITICAL = '#f44336'
export const WARNING = '#ff9800'

/** Distinct-enough shade for stop N, 1-based. */
export function stopColour(stop: number): string {
  const index = Math.max(stop - 1, 0)
  const base = STOP_COLOURS[index % STOP_COLOURS.length]
  const cycle = Math.floor(index / STOP_COLOURS.length)
  return cycle === 0 ? base : shade(base, cycle)
}

/** Darken by a fixed step per wrap of the hue list. */
function shade(hex: string, steps: number): string {
  const factor = Math.max(0.35, 1 - steps * 0.28)
  const value = parseInt(hex.slice(1), 16)
  const r = Math.round(((value >> 16) & 255) * factor)
  const g = Math.round(((value >> 8) & 255) * factor)
  const b = Math.round((value & 255) * factor)
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`
}
