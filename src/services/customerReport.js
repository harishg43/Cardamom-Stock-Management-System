import { isStockOwnedByCustomer } from './customerStockScope.js'

const getStockDate = (stock) => String(stock?.stockDate ?? '').slice(0, 10)

export const isStockOutRecord = (stock) => {
  if (stock?.movementType === 'in' || stock?.movementType === 'out') {
    return stock.movementType === 'out'
  }
  return Boolean(String(stock?.stockReason ?? '').trim()) || Number(stock?.afterDryWeight ?? 0) < 0
}

const hasValue = (value) => value != null && value !== ''

const hasDryData = (stock) =>
  hasValue(stock.beforeDryBags) ||
  hasValue(stock.beforeDryWeight) ||
  hasValue(stock.afterDryBags) ||
  hasValue(stock.afterDryWeight)

const uniqueTransactions = (stocks) => {
  const seenIds = new Set()
  return stocks.filter((stock) => {
    if (stock?.id == null || String(stock.id).trim() === '') return false
    const id = String(stock.id).trim()
    if (seenIds.has(id)) return false
    seenIds.add(id)
    return true
  })
}

export const getCustomerReportData = (stocks, customerId, fromDate, toDate, round = null) => {
  const customerStocks = uniqueTransactions(customerId
    ? stocks.filter((stock) => isStockOwnedByCustomer(stock, customerId))
    : stocks)
  const roundIsValid = !round || (
    Boolean(customerId) &&
    String(round.customerId ?? '') === String(customerId)
  )
  const periodStart = round?.startDate && round.startDate > fromDate
    ? round.startDate
    : round?.startDate && !fromDate
      ? round.startDate
      : fromDate
  const periodEnd = round?.endDate && (!toDate || round.endDate < toDate)
    ? round.endDate
    : toDate

  return {
    customerStocks,
    periodRecords: roundIsValid ? customerStocks.filter((stock) => {
      const stockDate = getStockDate(stock)
      return (!periodStart || stockDate >= periodStart) &&
        (!periodEnd || stockDate <= periodEnd) &&
        (!round || String(stock.roundId ?? '') === String(round.id)) &&
        hasDryData(stock)
    }) : [],
    balanceRecords: customerStocks.filter((stock) => !toDate || getStockDate(stock) <= toDate),
  }
}

const sumField = (records, field, absolute = false) => {
  const values = records
    .map((record) => record[field])
    .filter((value) => hasValue(value) && Number.isFinite(Number(value)))
    .map((value) => absolute ? Math.abs(Number(value)) : Number(value))
  return {
    value: values.reduce((total, value) => total + value, 0),
    hasValues: values.length > 0,
  }
}

export const getCustomerReportSummary = (records) => {
  const beforeDryWeight = sumField(records, 'beforeDryWeight', true)
  const afterDryWeight = sumField(records, 'afterDryWeight', true)
  const beforeDryBags = sumField(records, 'beforeDryBags')
  const afterDryBags = sumField(records, 'afterDryBags')
  const stockInRecords = records.filter((record) => !isStockOutRecord(record))
  const stockOutRecords = records.filter(isStockOutRecord)

  return {
    totalEntries: records.length,
    beforeDryEntries: records.filter(
      (record) => hasValue(record.beforeDryWeight) || hasValue(record.beforeDryBags),
    ).length,
    afterDryEntries: records.filter(
      (record) => hasValue(record.afterDryWeight) || hasValue(record.afterDryBags),
    ).length,
    beforeDryWeight,
    beforeDryBags,
    afterDryWeight,
    afterDryBags,
    stockIn: sumField(stockInRecords, 'afterDryWeight', true),
    stockOut: sumField(stockOutRecords, 'afterDryWeight', true),
    stockInEntries: stockInRecords.length,
    stockOutEntries: stockOutRecords.length,
    dryingRatio: beforeDryWeight.value > 0
      ? (afterDryWeight.value / beforeDryWeight.value) * 100
      : null,
  }
}

export const getCustomerRoundHistory = (rounds, customerId) =>
  customerId
    ? rounds.filter((round) => String(round.customerId ?? '') === String(customerId))
    : []
