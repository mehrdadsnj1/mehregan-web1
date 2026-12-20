import { generateVirtualStatements } from '../engines/billing'
import type { DailyReport, DailyTaskLog } from '../types/dailyReport'
import type { Database } from './mockDb'

export function applyVirtualStatements(db: Database, report: DailyReport, completed: DailyTaskLog[]) {
  const lines = generateVirtualStatements({ ...report, taskLogs: completed }, db.rates)
  if (lines.length !== completed.length) throw new Error('امضاهای صورت‌وضعیت کامل نیست.')
  for (const line of lines) {
    const index = db.statements.findIndex(
      (s) =>
        s.id === line.id ||
        (s.projectId === line.projectId && s.contractorId === line.contractorId && s.taskId === line.taskId),
    )
    const previous = db.statements[index]
    if (!previous) db.statements.push(line)
    else if (previous.status === 'virtual' && previous.id === line.id) db.statements[index] = line
    else throw new Error('برای این فعالیت صورت‌وضعیت دیگری ثبت شده است.')
  }
}
