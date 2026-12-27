declare module '*.md' {
  const text: string
  export default text
}
declare const WORD_MONO: string
declare const PDF_FONTS: Record<string,string>
declare const LeetSamples: typeof import('../samples/index.ts')
declare const markdownit: typeof import('markdown-it').default
declare const createEditor: typeof import('./editor.ts').createEditor
interface Window {
  createEditor: typeof createEditor
  LeetWord?: typeof import('./word.ts')
  LeetPDF?: typeof import('./pdf.ts')
}
declare module 'wawoff2' {
  const codec: {decompress(data:Uint8Array): Promise<Uint8Array>}
  export default codec
}
