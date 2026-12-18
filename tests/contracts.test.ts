import { describe, expect, expectTypeOf, it } from 'vitest'
import { taskStatusLabels, type ReportReview } from '../src/types/dailyReport'
import type { ProjectTask } from '../src/types/project'
import { roleLabels, type BackupSelection } from '../src/types/rbac'
import type { ContractorStatement } from '../src/types/statement'
import type { MaterialVariance, WarehouseTransaction } from '../src/types/warehouse'
import type { DependencyType } from '../src/types/wbs'

describe('Persian domain labels', () => {
  it('includes all eight base roles', () => {
    expect(Object.values(roleLabels)).toEqual([
      'مدیر سامانه', 'مدیر پروژه', 'مدیر کنترل پروژه', 'مدیر اجرایی',
      'سرپرست کارگاه', 'انباردار', 'بازرگانی', 'دفتر فنی',
    ])
  })

  it('distinguishes starting, ongoing and completed work', () => {
    expect(taskStatusLabels).toEqual({
      started: 'شروع', inProgress: 'در حال اجرا', completed: 'تکمیل',
    })
  })
})

// Checked by vue-tsc as part of the build.
type Issue = Extract<WarehouseTransaction, { type: 'OUT' }>
type Approved = Extract<ReportReview, { status: 'approved' }>
type Final = Extract<ContractorStatement, { status: 'finalApproved' }>
type ClosedVariance = Extract<MaterialVariance, { completed: true }>
type ManualTask = Extract<ProjectTask, { source: 'manual' }>

expectTypeOf<DependencyType>().toEqualTypeOf<'FS' | 'SS' | 'FF'>()
expectTypeOf<ManualTask['wbsItemId']>().toBeUndefined()
expectTypeOf<Omit<Issue, 'unitId'>>().not.toExtend<WarehouseTransaction>()
expectTypeOf<Omit<Issue, 'taskId'>>().not.toExtend<WarehouseTransaction>()
expectTypeOf<'inProgress'>().not.toExtend<ClosedVariance['decision']>()
expectTypeOf<Approved['approvals']['length']>().toEqualTypeOf<3>()
expectTypeOf<Approved['approvals'][0]['role']>().toEqualTypeOf<'siteSupervisor'>()
expectTypeOf<Approved['approvals'][1]['role']>().toEqualTypeOf<'executiveManager'>()
expectTypeOf<Approved['approvals'][2]['role']>().toEqualTypeOf<'projectControlManager'>()
expectTypeOf<Final['virtual']['approvals']>().toEqualTypeOf<Approved['approvals']>()
expectTypeOf<Omit<Final, 'actual'>>().not.toExtend<ContractorStatement>()
expectTypeOf<{ scope: 'selective'; domains: [] }>().not.toExtend<BackupSelection>()
