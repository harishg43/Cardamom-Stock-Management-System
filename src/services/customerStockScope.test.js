import test from 'node:test'
import assert from 'node:assert/strict'
import {
  getStockCustomerKey,
  isStockOwnedByCustomer,
} from './customerStockScope.js'

test('a user sees stock owned by their customer ID only', () => {
  const sameNameAndPhone = {
    farmerId: 'surlisamy-id',
    customerName: 'Gurusamy',
    customerPhone: '9961153291',
  }
  const selectedOwner = {
    ownerId: 'gurusamy-id',
    farmerId: 'gurusamy-id',
  }
  const adminOwned = {
    ownerId: 'admin-id',
    userId: 'admin-id',
  }
  const conflictingIds = {
    ownerId: 'surlisamy-id',
    userId: 'gurusamy-id',
  }

  assert.equal(isStockOwnedByCustomer(selectedOwner, 'gurusamy-id'), true)
  assert.equal(isStockOwnedByCustomer(sameNameAndPhone, 'gurusamy-id'), false)
  assert.equal(isStockOwnedByCustomer(adminOwned, 'gurusamy-id'), false)
  assert.equal(isStockOwnedByCustomer(conflictingIds, 'gurusamy-id'), false)
  assert.equal(isStockOwnedByCustomer(conflictingIds, 'surlisamy-id'), true)
  assert.equal(isStockOwnedByCustomer(selectedOwner, ''), false)
  assert.notEqual(
    getStockCustomerKey({ id: 1, customerName: 'Gurusamy' }),
    getStockCustomerKey({ id: 2, customerName: 'Gurusamy' }),
  )
})
