// Width estimate of an atlas node label in px (design §12.4): full-width characters take about twice the space.
export function labelWidth(s: string): number {
  let w = 6
  for (const ch of s) {
    const cp = ch.codePointAt(0)!
    w += cp >= 0x2e80 || (cp >= 0xff00 && cp <= 0xffef) ? 12.5 : 6.6
  }
  return Math.min(220, w)
}
