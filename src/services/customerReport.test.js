import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getCustomerReportData,
  getCustomerReportSummary,
  getCustomerRoundHistory,
  isStockOutRecord,
} from './customerReport.js'

test('customer report data uses profile IDs instead of names or phone numbers', () => {
  const stocks = [
    {
      id: 'target-period',
      farmerId: 'customer-a',
      customerName: 'Ravi',
      stockDate: '2025-01-05',
      beforeDryWeight: 10,
    },
    { id: 'target-balance', farmerId: 'customer-a', customerName: 'Ravi', stockDate: '2024-12-31' },
    { id: 'same-name', farmerId: 'customer-b', customerName: 'Ravi', stockDate: '2025-01-05' },
    { id: 'conflicting-owner', ownerId: 'customer-b', userId: 'customer-a', customerName: 'Ravi', stockDate: '2025-01-05' },
    { id: 'no-owner', farmerId: '', customerName: 'Ravi', stockDate: '2025-01-05' },
    { id: 'admin-stock', farmerId: 'admin-id', customerName: 'Admin', stockDate: '2025-01-05' },
  ]

  const report = getCustomerReportData(stocks, 'customer-a', '2025-01-01', '2025-01-31')

  assert.deepEqual(report.periodRecords.map((stock) => stock.id), ['target-period'])
  assert.deepEqual(report.balanceRecords.map((stock) => stock.id), [
    'target-period',
    'target-balance',
  ])
})

test('round history uses customer IDs only', () => {
  const rounds = [
    { id: 1, customerId: 'customer-a' },
    { id: 2, customerId: 'customer-b' },
    { id: 3, customerId: null, customerName: 'Ravi' },
  ]

  assert.deepEqual(getCustomerRoundHistory(rounds, 'customer-a'), [rounds[0]])
})

test('report records are unique, customer-specific, round-bound, and require dry data', () => {
  const stocks = [
    { id: 'a', ownerId: 'customer-a', roundId: 1, stockDate: '2025-01-03', beforeDryWeight: 10 },
    { id: 'a', ownerId: 'customer-a', roundId: 1, stockDate: '2025-01-03', beforeDryWeight: 10 },
    { id: 'b', ownerId: 'customer-a', roundId: 2, stockDate: '2025-01-04', afterDryWeight: 5 },
    { id: 'c', ownerId: 'customer-b', roundId: 1, stockDate: '2025-01-04', afterDryWeight: 6 },
    { id: 'd', ownerId: 'customer-a', roundId: 1, stockDate: '2025-01-02', afterDryWeight: 4 },
    { id: 'empty', ownerId: 'customer-a', roundId: 1, stockDate: '2025-01-04' },
    { id: 'blank', ownerId: 'customer-a', roundId: 1, stockDate: '2025-01-04', beforeDryWeight: '' },
  ]

  const report = getCustomerReportData(
    stocks,
    'customer-a',
    '2025-01-01',
    '2025-01-31',
    { id: 1, customerId: 'customer-a', startDate: '2025-01-03', endDate: '2025-01-10' },
  )

  assert.deepEqual(report.periodRecords.map((stock) => stock.id), ['a'])
})

test('empty date bounds include historical customer records', () => {
  const stocks = [
    { id: 'old', ownerId: 'customer-a', roundId: null, stockDate: '2021-06-15', beforeDryWeight: 12 },
    { id: 'new', ownerId: 'customer-a', stockDate: '2025-01-03', afterDryWeight: 8 },
    { id: 'other', ownerId: 'customer-b', stockDate: '2020-01-01', beforeDryWeight: 4 },
  ]

  const report = getCustomerReportData(stocks, 'customer-a', '', '')

  assert.deepEqual(report.periodRecords.map((stock) => stock.id), ['old', 'new'])
  assert.deepEqual(report.balanceRecords.map((stock) => stock.id), ['old', 'new'])
})

test('report summary sums known dry values and calculates after/before percentage', () => {
  const summary = getCustomerReportSummary([
    {
      id: 'in',
      movementType: 'in',
      beforeDryWeight: 10,
      beforeDryBags: 2,
      afterDryWeight: 6,
      afterDryBags: 1,
    },
    {
      id: 'out',
      movementType: 'out',
      beforeDryWeight: null,
      beforeDryBags: null,
      afterDryWeight: 2,
      afterDryBags: null,
    },
    { id: 'legacy-out', stockReason: 'damaged', afterDryWeight: -1 },
  ])

  assert.equal(summary.totalEntries, 3)
  assert.equal(summary.beforeDryEntries, 1)
  assert.equal(summary.afterDryEntries, 3)
  assert.equal(summary.beforeDryWeight.value, 10)
  assert.equal(summary.afterDryWeight.value, 9)
  assert.equal(summary.beforeDryBags.value, 2)
  assert.equal(summary.afterDryBags.value, 1)
  assert.equal(summary.dryingRatio, 90)
  assert.equal(summary.stockInEntries, 1)
  assert.equal(summary.stockOutEntries, 2)
  assert.equal(isStockOutRecord({ movementType: 'in', stockReason: 'legacy reason' }), false)
})
