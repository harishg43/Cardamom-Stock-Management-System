import test from 'node:test'
import assert from 'node:assert/strict'
import {
  getAggregateDryingRatio,
  getDryingRatio,
  getDryingRatioTotals,
  formatDryingRatio,
} from './dryingRatio.js'

test('drying ratio is before-dry weight divided by after-dry weight', () => {
  assert.equal(Number(getDryingRatio(408, 80.9).toFixed(3)), 5.043)
  assert.equal(Number(getDryingRatio(166, 33.9).toFixed(3)), 4.897)
  assert.equal(formatDryingRatio(getDryingRatio(408, 80.9)), '5.043')
  assert.equal(formatDryingRatio(getDryingRatio(166, 33.9)), '4.897')
})

test('missing or invalid weights do not produce a drying ratio', () => {
  assert.equal(getDryingRatio(null, 80.9), null)
  assert.equal(getDryingRatio(0, 80.9), null)
  assert.equal(getDryingRatio(408, null), null)
  assert.equal(getDryingRatio(408, -2), null)
  assert.equal(getDryingRatio(408, 0), null)
})

test('aggregate ratio uses only records with before and after drying weights', () => {
  const records = [
    { beforeDryWeight: 408, afterDryWeight: 80.9 },
    { beforeDryWeight: 166, afterDryWeight: 33.9 },
    { beforeDryWeight: null, afterDryWeight: 18.53 },
    { beforeDryWeight: 10, afterDryWeight: 2, stockReason: 'out' },
  ]

  const totals = getDryingRatioTotals(records)
  assert.equal(totals.beforeDryWeight, 574)
  assert.ok(Math.abs(totals.afterDryWeight - 114.8) < 1e-10)
  assert.ok(Math.abs(getAggregateDryingRatio(records) - 5) < 1e-10)
})
