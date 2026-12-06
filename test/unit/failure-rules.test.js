import { beforeEach, describe, expect, test } from 'vitest'
import {
  getRules,
  matchRule,
  resetFailureRules,
  setRules
} from '../../src/store/failure-rules.js'

describe('#failure-rules', () => {
  beforeEach(() => {
    resetFailureRules()
  })

  test('matches endpoint and method', () => {
    setRules([
      { endpoint: '/api/data/v9.2/incidents', method: 'POST', action: 'timeout' }
    ])

    expect(matchRule({ method: 'get', path: '/api/data/v9.2/incidents' })).toBeNull()
    expect(matchRule({ method: 'post', path: '/api/data/v9.2/incidents' })).toEqual({
      endpoint: '/api/data/v9.2/incidents',
      method: 'POST',
      action: 'timeout'
    })
  })

  test('counted rule is removed after its remaining matches', () => {
    setRules([
      { endpoint: '/api/data/v9.2/contacts', action: 'error', status: 503, count: 2 }
    ])

    expect(matchRule({ method: 'GET', path: '/api/data/v9.2/contacts' })).toMatchObject({ count: 1 })
    expect(matchRule({ method: 'GET', path: '/api/data/v9.2/contacts' })).toMatchObject({ count: 0 })
    expect(matchRule({ method: 'GET', path: '/api/data/v9.2/contacts' })).toBeNull()
  })

  test('persistent rule remains until reset', () => {
    setRules([{ endpoint: '/api/data/v9.2/accounts', action: 'empty' }])

    expect(matchRule({ method: 'GET', path: '/api/data/v9.2/accounts' })).toMatchObject({ action: 'empty' })
    expect(matchRule({ method: 'GET', path: '/api/data/v9.2/accounts' })).toMatchObject({ action: 'empty' })
  })

  test('getRules returns copies and reset clears rules', () => {
    setRules([{ endpoint: '/api/data/v9.2/contacts', action: 'error', count: 1 }])

    const returned = getRules()
    returned[0].action = 'empty'

    expect(getRules()[0].action).toBe('error')

    resetFailureRules()
    expect(getRules()).toEqual([])
  })

  test('timeout rule can be matched and counted', () => {
    setRules([{ endpoint: '/api/data/v9.2/incidents', method: 'POST', action: 'timeout', count: 1 }])

    expect(matchRule({ method: 'POST', path: '/api/data/v9.2/incidents' })).toMatchObject({
      action: 'timeout',
      count: 0
    })
  })
})
