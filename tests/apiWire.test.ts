import { describe, expect, it } from 'vitest'
import { reactive } from 'vue'
import { fromWire, toWire } from '../src/services/adapters/api/wire'
import { jalaliTime } from '../src/utils/persian'

describe('API wire values', () => {
  it('converts real working dates recursively without shifting signed timestamps or the ISO anchor', () => {
    const timestamp = '2026-04-15T23:45:00Z'
    const domain = reactive({
      startDate: '1405/1/26',
      startISO: '2026-04-15',
      tasks: [{ finishDate: '1405/1/27', availableFrom: undefined }],
      final: { finalizedAtJalali: '1405/1/26', approval: { signedAt: timestamp } },
      from: '1405/1/26',
      to: '1405/1/27',
    })
    const wire = toWire(domain)
    expect(wire).toEqual({
      startDate: '2026-04-15',
      startISO: '2026-04-15',
      tasks: [{ finishDate: '2026-04-16', availableFrom: undefined }],
      final: { finalizedAtJalali: '2026-04-15', approval: { signedAt: timestamp } },
      from: '2026-04-15',
      to: '2026-04-16',
    })
    expect(fromWire(wire)).toStrictEqual(domain)
    expect(domain.startDate).toBe('1405/1/26')
    expect(fromWire({ events: [{ date: timestamp }] })).toEqual({ events: [{ date: jalaliTime(timestamp) }] })
  })

  it('normalizes Persian and Arabic digits and encodes empty optional form values for clearing', () => {
    expect(
      toWire({
        measuredDate: ' ۱۴۰۵/۰۱/۲۶ ',
        requiredBy: '١٤٠٥/١/٢٦',
        expectedDelivery: ' ',
        avatarUrl: '',
        signatureUrl: '',
        notes: '',
      }),
    ).toEqual({
      measuredDate: '2026-04-15',
      requiredBy: '2026-04-15',
      expectedDelivery: null,
      avatarUrl: null,
      signatureUrl: null,
      notes: '',
    })
    expect(() => fromWire({ date: '2025-02-29' })).toThrow(/تاریخ/)
    expect(() => toWire({ date: '1405/13/1' })).toThrow(/تاریخ/)
  })

  it('uses plain decimal strings even for tiny values, preserving signed and unpriced money', () => {
    const domain = {
      materials: [{ quantity: { value: 0.00000001, unit: 'تن' } }],
      onHand: 3.75,
      amountRial: null,
      quantity: 0.1,
      netPayableRial: -470,
      progress: { actual: 20.25, planned: 30 },
      variance: -0.5,
      variancePercent: null,
      actual: { volume: { value: 1.25, unit: 'متر' } },
      decision: { source: 'manual', value: 2.5 },
      volumeValue: 3.2,
    }
    const wire = toWire(domain)
    expect(wire).toEqual({
      materials: [{ quantity: { value: '0.00000001', unit: 'تن' } }],
      onHand: '3.75',
      amountRial: null,
      quantity: '0.1',
      netPayableRial: -470,
      progress: { actual: '20.25', planned: '30' },
      variance: '-0.5',
      variancePercent: null,
      actual: { volume: { value: '1.25', unit: 'متر' } },
      decision: { source: 'manual', value: '2.5' },
      volumeValue: '3.2',
    })
    expect(fromWire(wire)).toEqual(domain)
    expect(fromWire({ averageDailyRate: '0.500' })).toEqual({ averageDailyRate: 0.5 })
  })

  it('leaves identifiers, labels, display quantities, unrelated text and route parameters intact', () => {
    const untouched = {
      id: '2026-04-15',
      code: '0003',
      note: '1405/1/26',
      items: [{ value: '0450', label: '005', name: '1', unit: 'عدد' }],
      requests: [
        { request: { id: '007' }, quantity: '1' },
        { request: {}, quantity: '۵۰ عدد' },
      ],
      to: { name: 'reviews', query: { variance: '0042', date: 'search' } },
      stage: { value: 'requested' },
      preferences: { critical: true, reports: false, weekly: false, variance: true },
    }
    expect(toWire(untouched)).toEqual(untouched)
    expect(fromWire(untouched)).toEqual(untouched)
    expect(fromWire('2026-04-15')).toBe('2026-04-15')
  })

  it('preserves matrix metadata and exact override quantities including explicit suppression', () => {
    const location = { floorId: '03', spaceId: '2026-04-15', wbsItemId: '007' }
    const draft = {
      matrixRevision: 4,
      selectionHash: 'a'.repeat(64),
      boqOverrides: [
        { ...location, unitId: 'A', quantity: { unit: 'مترمربع', value: 0 } },
        { ...location, unitId: 'B', quantity: { unit: 'مترمربع', value: 2.75 } },
      ],
    }
    const wire = toWire(draft)
    expect(wire).toEqual({
      ...draft,
      boqOverrides: [
        { ...location, unitId: 'A', quantity: { unit: 'مترمربع', value: '0' } },
        { ...location, unitId: 'B', quantity: { unit: 'مترمربع', value: '2.75' } },
      ],
    })
    expect(fromWire(wire)).toStrictEqual(draft)
  })

  it('rejects invalid numbers and wire amounts that would lose precision', () => {
    for (const amountRial of [0.1, '12', Number.MAX_SAFE_INTEGER + 1, Infinity]) {
      expect(() => fromWire({ amountRial })).toThrow(/ریالی/)
      expect(() => toWire({ amountRial })).toThrow(/ریالی/)
    }
    for (const onHand of ['1.0000000000000001', '9007199254740993', '1e-5', '12.', 'NaN', 12])
      expect(() => fromWire({ onHand })).toThrow(/اعشاری/)
    expect(() => toWire({ volumeValue: NaN })).toThrow(/اعشاری/)
  })
})
