/** Local reports use current records and document metadata, never inferred outcomes or calls to an LLM. */
import type { SiminFiles } from './simin-files.ts'
import type { SiminDocs } from './simin-meta.ts'
import type { SiminProjectRecords } from './simin-records.ts'
import { SiminFileError } from './simin-fs.ts'

export interface ReportSources { files: SiminFiles; docs: SiminDocs; records: SiminProjectRecords }

/** Local dates follow the computer's time zone, including when the app resumes from sleep. */
export function localDay(now: Date): string {
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-')
}

/** Group changes since Monday by project, or collect current unresolved work for a morning brief. */
export async function siminReport(work: ReportSources, now: Date, scope = '', morning = false, previous = false) {
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() - (start.getDay() + 6) % 7)
  const end = previous ? new Date(start.getTime() - 1) : now
  if (previous) start.setDate(start.getDate() - 7)
  const inWeek = (value: number) => value >= start.getTime() && value <= end.getTime()
  const projects = (await work.files.projects()).filter(project => !scope || project.name === scope)
  if (scope && !projects.length) throw new SiminFileError('missing')
  const lines = [morning ? '# 晨间简报 · ' + localDay(now) : '# 工作周报 · ' + localDay(start) + ' 至 ' + localDay(end)]
  let count = 0
  for (const project of projects) {
    const section: string[] = []
    function add(title: string, items: string[]): void {
      if (!items.length) return
      count += items.length
      section.push('### ' + title, ...items.map(item => '- ' + item.replace(/\s+/gu, ' ').slice(0, 650)))
    }
    const records = await work.records.list(project.name)
    if (!morning) {
      const docs = await work.docs.summary(project.name)
      add('已定稿', project.documents.flatMap(name => {
        const doc = docs[name]
        return doc?.final && doc.finalizedAt && inWeek(doc.finalizedAt)
          ? [name + ' ' + (doc.ver ?? '') + (doc.dirty ? '（另有未定稿修改）' : '')] : []
      }))
      add('新增或修改的草稿', project.files.filter(file => file.kind === 'document' && inWeek(file.modifiedAt)
        && (!docs[file.name]?.final || docs[file.name]?.dirty)).map(file => file.name))
      add('已拍板', records.decisions.filter(row => row.status === 'decided' && inWeek(row.updatedAt ?? row.createdAt))
        .map(row => row.text + (row.choice ? ' → ' + row.choice : '')))
      add('已完成待办', records.todos.filter(row => row.status === 'done' && inWeek(row.updatedAt ?? row.createdAt)).map(row => row.text))
      add('新增需求', records.reqs.filter(row => inWeek(row.createdAt)).map(row => row.text))
      add('新增证据', records.evidence.filter(row => inWeek(row.createdAt)).map(row => row.text))
    }
    if (!previous) {
      add('当前待拍板', records.decisions.filter(row => row.status === 'pending').map(row => row.text))
      add('当前待办', records.todos.filter(row => row.status === 'open').map(row => row.text + (row.due ? ' · ' + row.due : '')))
    }
    if (section.length) lines.push('', '## ' + project.name, ...section)
  }
  if (!count) lines.push('', morning ? '暂无待办和待拍板事项。' : '所选时间内暂无可汇总的项目记录。')
  const report = lines.join('\n')
  return { count, report: report.length > 40_000 ? report.slice(0, 39_950) + '\n\n内容较多，请选择单个项目重新汇总。' : report }
}
