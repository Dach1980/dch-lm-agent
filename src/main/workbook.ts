// The standalone distribution supports the in-memory Workbook API without
// the Node streaming reader's unzipper / binary / traverse dependency chain.
export async function workbookEngine(): Promise<typeof import('exceljs')> {
  const bundle = await import('exceljs/dist/exceljs.min.js')
  return bundle.default
}
