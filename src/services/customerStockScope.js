export const getStockCustomerId = (stock) =>
  String(stock?.ownerId || stock?.farmerId || stock?.userId || '')

export const getStockCustomerKey = (stock) =>
  getStockCustomerId(stock) || `unassigned:${String(stock?.id ?? '')}`

export const isStockOwnedByCustomer = (stock, customerId) =>
  Boolean(customerId) && getStockCustomerId(stock) === String(customerId)
