export const getDryingRatio = (beforeDryWeight, afterDryWeight) => {
  if (
    beforeDryWeight == null ||
    afterDryWeight == null ||
    beforeDryWeight === '' ||
    afterDryWeight === ''
  ) {
    return null
  }
  const before = Number(beforeDryWeight)
  const after = Number(afterDryWeight)
  if (!Number.isFinite(before) || before <= 0 || !Number.isFinite(after) || after <= 0) {
    return null
  }
  return before / after
}

export const formatDryingRatio = (value) => {
  if (!Number.isFinite(value)) return '-'
  return value.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')
}

export const getDryingRatioTotals = (records) =>
  records.reduce(
    (totals, record) => {
      const ratio = getDryingRatio(record.beforeDryWeight, record.afterDryWeight)
      const isStockOut = record.movementType === 'in' || record.movementType === 'out'
        ? record.movementType === 'out'
        : Boolean(String(record.stockReason ?? '').trim()) ||
          Number(record.afterDryWeight) < 0
      if (ratio !== null && !isStockOut) {
        totals.beforeDryWeight += Number(record.beforeDryWeight)
        totals.afterDryWeight += Number(record.afterDryWeight)
      }
      return totals
    },
    { beforeDryWeight: 0, afterDryWeight: 0 },
  )

export const getAggregateDryingRatio = (records) => {
  const totals = getDryingRatioTotals(records)
  return getDryingRatio(totals.beforeDryWeight, totals.afterDryWeight) ?? null
}
