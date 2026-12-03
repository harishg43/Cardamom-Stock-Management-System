import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getCustomerRounds,
  getNextCustomerRoundNumber,
  getOpenCustomerRound,
} from './customerRounds.js'

test('customers can have independent active Round 1 records', () => {
  const rounds = [
    { id: 1, customerId: 'gurusamy', roundNumber: 1, status: 'open' },
    { id: 2, customerId: 'ravi', roundNumber: 1, status: 'open' },
    { id: 3, customerId: 'kumar', roundNumber: 1, status: 'open' },
  ]

  for (const customerId of ['gurusamy', 'ravi', 'kumar']) {
    assert.equal(getOpenCustomerRound(rounds, customerId)?.roundNumber, 1)
    assert.equal(getCustomerRounds(rounds, customerId).length, 1)
  }
})

test('finishing a round advances only that customer sequence', () => {
  const rounds = [
    { id: 1, customerId: 'gurusamy', roundNumber: 1, status: 'finished' },
    { id: 2, customerId: 'ravi', roundNumber: 1, status: 'open' },
    { id: 3, customerId: 'kumar', roundNumber: 1, status: 'open' },
  ]
  const gurusamyRounds = getCustomerRounds(rounds, 'gurusamy')

  assert.equal(getOpenCustomerRound(rounds, 'gurusamy'), null)
  assert.equal(getNextCustomerRoundNumber(gurusamyRounds), 2)
  assert.equal(getOpenCustomerRound(rounds, 'ravi')?.id, 2)
  assert.equal(getOpenCustomerRound(rounds, 'kumar')?.id, 3)
})
