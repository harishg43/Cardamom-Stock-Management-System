export const getCustomerRounds = (rounds, customerId) =>
  customerId
    ? rounds.filter((round) => String(round.customerId ?? '') === String(customerId))
    : []

export const getOpenCustomerRound = (rounds, customerId) =>
  getCustomerRounds(rounds, customerId).find((round) => round.status === 'open') ?? null

export const getNextCustomerRoundNumber = (customerRounds) =>
  customerRounds.reduce(
    (maximum, round) => Math.max(maximum, Number(round.roundNumber) || 0),
    customerRounds.length,
  ) + 1
