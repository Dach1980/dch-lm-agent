/** Fail closed: arbitrary shells cannot be reliably classified as read-only. */
export function isReadOnlyTool(name: string): boolean {
  return name === 'list_dir' || name === 'read_file' || name === 'analyze_data' || ['extract_document','search_corpus','compare_ocr','evaluate_retrieval'].includes(name)
}
