/** WCAG's contrast between two colours, each as its red, green and blue from 0 to 255. */
export const contrast = (a: readonly number[], b: readonly number[]) => {
  const luminance = (rgb: readonly number[]) => {
    const [r = 0, g = 0, b = 0] = rgb.map(channel => {
      const c = channel / 255

      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })

    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const [one, other] = [luminance(a) + 0.05, luminance(b) + 0.05]

  return Math.max(one, other) / Math.min(one, other)
}
