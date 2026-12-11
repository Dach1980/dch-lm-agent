export function chartData(text: string): {title: string; items: {label: string; value: number}[]} | null {
  try {
    const d = JSON.parse(text)
    if (typeof d.title !== 'string' || d.title.length > 120 || !Array.isArray(d.items) || !d.items.length || d.items.length > 20) return null
    if (!d.items.every((i: any) => i && typeof i.label === 'string' && i.label.length <= 100 && typeof i.value === 'number' && Number.isFinite(i.value) && i.value >= 0)) return null
    return d
  } catch { return null }
}
