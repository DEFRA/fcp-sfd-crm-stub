import { readFileSync } from 'node:fs'
import { describe, test, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import { createServer } from '../../../src/server.js'
import { reset as resetRequestHistory } from '../../../src/store/request-history.js'
import {
  hasEntity,
  resetEntities
} from '../../../src/store/entities.js'
import { resetFailureRules } from '../../../src/store/failure-rules.js'

describe('#stub-admin', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  beforeEach(() => {
    resetRequestHistory()
    resetEntities()
    resetFailureRules()
  })

  afterAll(async () => {
    await server.stop()
  })

  test('returns empty array when request history is empty', async () => {
    const response = await server.inject({
      method: 'GET',
      url: '/stub/requests'
    })

    expect(response.statusCode).toBe(200)
    expect(JSON.parse(response.payload)).toEqual([])
  })

  test('returns recorded CRM requests in order with expected fields', async () => {
    await server.inject({
      method: 'GET',
      url: "/api/data/v9.2/contacts?$select=contactid&$filter=rpa_capcustomerid eq '2024001'"
    })

    await server.inject({
      method: 'POST',
      url: '/api/data/v9.2/incidents',
      payload: {
        title: 'Document Upload - SBI 800000123',
        description: 'Online submission with attached documents'
      }
    })

    const response = await server.inject({
      method: 'GET',
      url: '/stub/requests'
    })

    expect(response.statusCode).toBe(200)
    const payload = JSON.parse(response.payload)

    expect(payload).toHaveLength(2)
    expect(payload[0]).toMatchObject({
      method: 'GET',
      endpoint: '/api/data/v9.2/contacts',
      requestBody: null,
      responseStatus: 200
    })
    expect(payload[0].timestamp).toEqual(expect.any(String))

    expect(payload[1]).toMatchObject({
      method: 'POST',
      endpoint: '/api/data/v9.2/incidents',
      requestBody: {
        title: 'Document Upload - SBI 800000123',
        description: 'Online submission with attached documents'
      },
      responseStatus: 200
    })
    expect(payload[1].timestamp).toEqual(expect.any(String))
  })

  test('reset clears entity records as well as request history', async () => {
    await server.inject({
      method: 'PATCH',
      url: '/api/data/v9.2/incidents(11111111-1111-4111-8111-111111111111)',
      payload: { title: 'Case' },
      headers: { 'if-none-match': '*' }
    })
    await server.inject({
      method: 'PATCH',
      url: '/api/data/v9.2/rpa_activitymetadatas(33333333-3333-4333-8333-333333333333)',
      payload: { rpa_name: 'file.pdf' },
      headers: { 'if-none-match': '*' }
    })

    const resetResponse = await server.inject({
      method: 'POST',
      url: '/stub/reset'
    })

    expect(resetResponse.statusCode).toBe(204)
    expect(hasEntity('incidents', '11111111-1111-4111-8111-111111111111')).toBe(false)
    expect(hasEntity('rpa_activitymetadatas', '33333333-3333-4333-8333-333333333333')).toBe(false)

    const repeatResponse = await server.inject({
      method: 'PATCH',
      url: '/api/data/v9.2/incidents(11111111-1111-4111-8111-111111111111)',
      payload: { title: 'Case' },
      headers: { 'if-none-match': '*' }
    })
    expect(repeatResponse.statusCode).toBe(204)
  })

  test('reset clears request history and returns 204', async () => {
    await server.inject({
      method: 'GET',
      url: "/api/data/v9.2/accounts?$select=accountid&$filter=rpa_sbinumber eq '800000123'"
    })

    const resetResponse = await server.inject({
      method: 'POST',
      url: '/stub/reset'
    })

    expect(resetResponse.statusCode).toBe(204)

    const historyResponse = await server.inject({
      method: 'GET',
      url: '/stub/requests'
    })

    expect(historyResponse.statusCode).toBe(200)
    expect(JSON.parse(historyResponse.payload)).toEqual([])
  })

  test('returns zero totals and null times when nothing has been recorded', async () => {
    const response = await server.inject({
      method: 'GET',
      url: '/stub/stats'
    })

    expect(response.statusCode).toBe(200)
    expect(JSON.parse(response.payload)).toEqual({
      total: 0,
      firstRequestAt: null,
      lastRequestAt: null,
      byRoute: []
    })
  })

  test('returns totals for recorded CRM requests grouped by route pattern', async () => {
    await server.inject({
      method: 'GET',
      url: "/api/data/v9.2/contacts?$select=contactid&$filter=rpa_capcustomerid eq '2024001'"
    })
    await server.inject({
      method: 'PATCH',
      url: '/api/data/v9.2/incidents(11111111-1111-4111-8111-111111111111)',
      payload: { title: 'Case' },
      headers: { 'if-none-match': '*' }
    })
    await server.inject({
      method: 'PATCH',
      url: '/api/data/v9.2/incidents(22222222-2222-4222-8222-222222222222)',
      payload: { title: 'Case' },
      headers: { 'if-none-match': '*' }
    })

    const response = await server.inject({
      method: 'GET',
      url: '/stub/stats'
    })

    expect(response.statusCode).toBe(200)
    const payload = JSON.parse(response.payload)

    expect(payload.total).toBe(3)
    expect(payload.firstRequestAt).toEqual(expect.any(String))
    expect(payload.lastRequestAt).toEqual(expect.any(String))
    expect(payload.byRoute).toEqual([
      { method: 'GET', route: '/api/data/v9.2/contacts', status: 200, count: 1 },
      { method: 'PATCH', route: '/api/data/v9.2/incidents({id})', status: 204, count: 2 }
    ])
  })

  test('does not count requests to the admin endpoints', async () => {
    await server.inject({ method: 'GET', url: '/stub/requests' })
    await server.inject({ method: 'GET', url: '/stub/stats' })

    const response = await server.inject({
      method: 'GET',
      url: '/stub/stats'
    })

    expect(JSON.parse(response.payload).total).toBe(0)
  })

  test('reset clears request totals', async () => {
    await server.inject({
      method: 'GET',
      url: "/api/data/v9.2/accounts?$select=accountid&$filter=rpa_sbinumber eq '800000123'"
    })

    await server.inject({
      method: 'POST',
      url: '/stub/reset'
    })

    const response = await server.inject({
      method: 'GET',
      url: '/stub/stats'
    })

    expect(response.statusCode).toBe(200)
    expect(JSON.parse(response.payload)).toEqual({
      total: 0,
      firstRequestAt: null,
      lastRequestAt: null,
      byRoute: []
    })
  })

  test('config accepts and returns active failure rules', async () => {
    const postResponse = await server.inject({
      method: 'POST',
      url: '/stub/config',
      payload: {
        rules: [{ endpoint: '/api/data/v9.2/contacts', action: 'error', status: 503, count: 2 }]
      }
    })

    expect(postResponse.statusCode).toBe(200)
    expect(JSON.parse(postResponse.payload)).toEqual({
      rules: [{ endpoint: '/api/data/v9.2/contacts', action: 'error', status: 503, count: 2 }]
    })

    const getResponse = await server.inject({ method: 'GET', url: '/stub/config' })
    expect(getResponse.statusCode).toBe(200)
    expect(JSON.parse(getResponse.payload).rules).toHaveLength(1)
  })

  test('error rule fires only for the configured count', async () => {
    await server.inject({
      method: 'POST',
      url: '/stub/config',
      payload: {
        rules: [{ endpoint: '/api/data/v9.2/contacts', action: 'error', status: 500, count: 2 }]
      }
    })

    const first = await server.inject({ method: 'GET', url: '/api/data/v9.2/contacts?$filter=rpa_capcustomerid eq 2024001' })
    const second = await server.inject({ method: 'GET', url: '/api/data/v9.2/contacts?$filter=rpa_capcustomerid eq 2024001' })
    const third = await server.inject({ method: 'GET', url: '/api/data/v9.2/contacts?$filter=rpa_capcustomerid eq 2024001' })

    expect(first.statusCode).toBe(500)
    expect(second.statusCode).toBe(500)
    expect(third.statusCode).toBe(200)

    const configResponse = await server.inject({ method: 'GET', url: '/stub/config' })
    expect(JSON.parse(configResponse.payload)).toEqual({ rules: [] })
  })

  test('empty rule returns an empty value array', async () => {
    await server.inject({
      method: 'POST',
      url: '/stub/config',
      payload: {
        rules: [{ endpoint: '/api/data/v9.2/accounts', method: 'GET', action: 'empty' }]
      }
    })

    const response = await server.inject({ method: 'GET', url: '/api/data/v9.2/accounts?$filter=rpa_sbinumber eq 800000123' })
    expect(response.statusCode).toBe(200)
    expect(JSON.parse(response.payload)).toEqual({ value: [] })
  })

  test('delay rule waits before normal handling', async () => {
    await server.inject({
      method: 'POST',
      url: '/stub/config',
      payload: {
        rules: [{ endpoint: '/api/data/v9.2/rpa_documenttypeses', action: 'delay', ms: 20 }]
      }
    })

    const startedAt = Date.now()
    const response = await server.inject({ method: 'GET', url: '/api/data/v9.2/rpa_documenttypeses?$filter=rpa_documenttype eq Test' })

    expect(response.statusCode).toBe(200)
    expect(Date.now() - startedAt).toBeGreaterThanOrEqual(15)
  })

  test('reset clears active failure rules', async () => {
    await server.inject({
      method: 'POST',
      url: '/stub/config',
      payload: {
        rules: [{ endpoint: '/api/data/v9.2/contacts', action: 'error', status: 503 }]
      }
    })

    const resetResponse = await server.inject({ method: 'POST', url: '/stub/reset' })
    expect(resetResponse.statusCode).toBe(204)

    const configResponse = await server.inject({ method: 'GET', url: '/stub/config' })
    expect(JSON.parse(configResponse.payload)).toEqual({ rules: [] })

    const normalResponse = await server.inject({ method: 'GET', url: '/api/data/v9.2/contacts?$filter=rpa_capcustomerid eq 2024001' })
    expect(normalResponse.statusCode).toBe(200)
  })

  test('rejects a rule that targets a stub control endpoint', async () => {
    const response = await server.inject({
      method: 'POST',
      url: '/stub/config',
      payload: {
        rules: [{ endpoint: '/stub/reset', action: 'error' }]
      }
    })

    expect(response.statusCode).toBe(400)
  })

  test('records a simulated $batch error with its parts and no part statuses', async () => {
    await server.inject({
      method: 'POST',
      url: '/stub/config',
      payload: {
        rules: [{ endpoint: '/api/data/v9.2/$batch', method: 'POST', action: 'error', status: 503 }]
      }
    })

    const batchResponse = await server.inject({
      method: 'POST',
      url: '/api/data/v9.2/$batch',
      payload: readFileSync(new URL('../../fixtures/consumer-changeset.txt', import.meta.url), 'utf8'),
      headers: { 'content-type': 'multipart/mixed;boundary=batch_0f0f0f0f-0000-4000-8000-000000000001' }
    })
    expect(batchResponse.statusCode).toBe(503)

    const history = JSON.parse((await server.inject({ method: 'GET', url: '/stub/requests' })).payload)
    expect(history).toHaveLength(1)
    expect(history[0].responseStatus).toBe(503)
    expect(history[0].requestBody.parts).toHaveLength(3)
    expect(history[0].requestBody.parts.map((part) => part.responseStatus)).toEqual([null, null, null])
  })

  test('rejects a delay rule without milliseconds', async () => {
    const response = await server.inject({
      method: 'POST',
      url: '/stub/config',
      payload: {
        rules: [{ endpoint: '/api/data/v9.2/contacts', action: 'delay' }]
      }
    })

    expect(response.statusCode).toBe(400)
  })

  test('rejects an empty rule targeting a non-GET method', async () => {
    const response = await server.inject({
      method: 'POST',
      url: '/stub/config',
      payload: {
        rules: [{ endpoint: '/api/data/v9.2/accounts', method: 'POST', action: 'empty' }]
      }
    })

    expect(response.statusCode).toBe(400)
  })

  test('returns recorded CRM requests in order with expected fields', async () => {
    await server.inject({
      method: 'GET',
      url: "/api/data/v9.2/contacts?$select=contactid&$filter=rpa_capcustomerid eq '2024001'"
    })

    await server.inject({
      method: 'POST',
      url: '/api/data/v9.2/incidents',
      payload: {
        title: 'Document Upload - SBI 800000123',
        description: 'Online submission with attached documents'
      }
    })

    const response = await server.inject({
      method: 'GET',
      url: '/stub/requests'
    })

    expect(response.statusCode).toBe(200)
    const payload = JSON.parse(response.payload)

    expect(payload).toHaveLength(2)
    expect(payload[0]).toMatchObject({
      method: 'GET',
      endpoint: '/api/data/v9.2/contacts',
      requestBody: null,
      responseStatus: 200
    })
    expect(payload[0].timestamp).toEqual(expect.any(String))

    expect(payload[1]).toMatchObject({
      method: 'POST',
      endpoint: '/api/data/v9.2/incidents',
      requestBody: {
        title: 'Document Upload - SBI 800000123',
        description: 'Online submission with attached documents'
      },
      responseStatus: 200
    })
    expect(payload[1].timestamp).toEqual(expect.any(String))
  })
})
