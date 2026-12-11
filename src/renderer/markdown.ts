import { chartData } from './chart'
import DOMPurify from 'dompurify'
import hljs from 'highlight.js/lib/core'
import bash from 'highlight.js/lib/languages/bash'
import css from 'highlight.js/lib/languages/css'
import js from 'highlight.js/lib/languages/javascript'
import json from 'highlight.js/lib/languages/json'
import ps from 'highlight.js/lib/languages/powershell'
import py from 'highlight.js/lib/languages/python'
import ts from 'highlight.js/lib/languages/typescript'
import xml from 'highlight.js/lib/languages/xml'
import { marked } from 'marked'

Object.entries({ bash, css, javascript: js, json, powershell: ps, python: py, typescript: ts, xml }).forEach(([n, l]) => hljs.registerLanguage(n, l))
const esc = (t: string) => t.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)

marked.use({
  gfm: true, breaks: true,
  renderer: {
    // marked 13: code(text, lang); marked 14+: code({ text, lang }) — поддерживаем оба вида
    code: ((...args: unknown[]) => {
      const first = args[0]
      const text = typeof first === 'string' ? first : String((first as { text?: string }).text ?? '')
      const lang = typeof first === 'string' ? (args[1] as string | undefined) : (first as { lang?: string }).lang
      const l = (lang || '').split(/\s/)[0]
      if (l === 'dch-chart') {
        const d = chartData(text)
        if (d) {
          const max = Math.max(1, ...d.items.map(i => i.value))
          return '<div class="chart"><strong>'+esc(d.title)+'</strong>'+d.items.map(i => '<div class="chart-row"><span>'+esc(i.label)+'</span><div class="chart-track"><div class="chart-fill" style="width:'+ (i.value/max*100) +'%"></div></div><span>'+i.value+'</span></div>').join('')+'</div>'
        }
      }
      const html = l && hljs.getLanguage(l) ? hljs.highlight(text, { language: l }).value : esc(text)
      return `<div class="code"><button class="copy">Копировать</button><pre><code class="hljs">${html}</code></pre></div>`
    }) as never
  }
})
export const renderMd = (t: string): string => DOMPurify.sanitize(marked.parse(t, { async: false }) as string)
