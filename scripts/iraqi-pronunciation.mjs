// Offline review only. Pass individual clip filenames to limit the list.
import {readFileSync, mkdirSync, writeFileSync} from 'node:fs'
const tours = JSON.parse(readFileSync(new URL('../src/components/guideTours.json', import.meta.url),'utf8'))
const terms = new Map(Object.entries({
  'اممم':'إمم', 'هسّه':'هَسَّه', 'باچر':'باچِر', 'تگدر':'تِگْدَر', 'شگد':'شْگَد',
  'هيچ':'هِيچ', 'گول':'گُول', 'ستين':'سِتّين', 'فولت':'فُولْت', 'أوم':'أُوم',
  'PDF':'بي دي إف', 'AI':'إي آي', 'mA':'مِلّي أمبير', 'kHz':'كيلو هِرتز'
}))
const selected = new Set(process.argv.slice(2))
const all = selected.size === 0
const plan = []
for (const [topic, tour] of Object.entries(tours)) {
  const lines = [...tour.steps.map(step => step.line[0]),tour.finish[0]]
  for (const [i, original] of lines.entries()) {
    const file = 'ar-'+topic+'-'+i+'.mp3'
    if (!all && !selected.delete(file)) continue
    const draft = original.replace(/[\p{L}\p{M}]+/gu, word => terms.get(word) ?? word)
    if (!all || draft !== original) plan.push({file, original, draft})
  }
}
if (selected.size) throw Error('Unknown clip name')
const out = new URL('../EngHub-private/iraqi-guide/',import.meta.url)
mkdirSync(out,{recursive:true})
writeFileSync(new URL(all?'pronunciation-plan.json':'selected-plan.json',out),JSON.stringify(plan,null,2))
console.log(plan.length,'clips for review')
