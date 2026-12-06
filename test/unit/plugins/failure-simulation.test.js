import { beforeEach, describe, expect, test, vi } from 'vitest'
import { failureSimulation } from '../../../src/plugins/failure-simulation.js'
import { resetFailureRules, setRules } from '../../../src/store/failure-rules.js'

const makeH = () => {
  const response = vi.fn(() => {
    const result = { code: vi.fn(() => result), takeover: vi.fn(() => result) }
    return result
  })
  return { continue: Symbol('continue'), response }
}

describe('#failure-simulation', () => {
  let handler

  beforeEach(() => {
    resetFailureRules()
    const server = {
      ext: vi.fn((_event, nextHandler) => {
        handler = nextHandler
      })
    }
    failureSimulation.plugin.register(server)
  })

  test('continues when no rule matches', async () => {
    const h = makeH()
    const request = { method: 'GET', path: '/api/data/v9.2/contacts', logger: { info: vi.fn() } }

    expect(await handler(request, h)).toBe(h.continue)
  })

  test('continues for a stub control endpoint even when a rule targets it', async () => {
    setRules([{ endpoint: '/stub/reset', action: 'error' }])
    const h = makeH()
    const request = { method: 'POST', path: '/stub/reset', logger: { info: vi.fn() } }

    expect(await handler(request, h)).toBe(h.continue)
  })

  test('returns configured error status and body', async () => {
    setRules([{ endpoint: '/api/data/v9.2/contacts', action: 'error', status: 503, body: { reason: 'maintenance' } }])
    const h = makeH()
    const request = { method: 'GET', path: '/api/data/v9.2/contacts', route: { path: '/api/data/v9.2/contacts' }, payload: null, logger: { info: vi.fn() } }

    await handler(request, h)

    expect(h.response).toHaveBeenCalledWith({ reason: 'maintenance' })
  })

  test('returns empty response', async () => {
    setRules([{ endpoint: '/api/data/v9.2/accounts', action: 'empty' }])
    const h = makeH()
    const request = { method: 'GET', path: '/api/data/v9.2/accounts', route: { path: '/api/data/v9.2/accounts' }, payload: null, logger: { info: vi.fn() } }

    await handler(request, h)

    expect(h.response).toHaveBeenCalledWith({ value: [] })
  })

  test('delays before continuing', async () => {
    setRules([{ endpoint: '/api/data/v9.2/rpa_documenttypeses', action: 'delay', ms: 1 }])
    const h = makeH()
    const request = { method: 'GET', path: '/api/data/v9.2/rpa_documenttypeses', logger: { info: vi.fn() } }

    expect(await handler(request, h)).toBe(h.continue)
  })

  test('timeout rule remains pending', async () => {
    setRules([{ endpoint: '/api/data/v9.2/incidents', method: 'POST', action: 'timeout' }])
    const h = makeH()
    const request = { method: 'POST', path: '/api/data/v9.2/incidents', logger: { info: vi.fn() } }

    const result = handler(request, h)
    const settled = await Promise.race([
      result.then(() => 'settled'),
      new Promise((resolve) => setTimeout(() => resolve('pending'), 10))
    ])

    expect(settled).toBe('pending')
  })
})
