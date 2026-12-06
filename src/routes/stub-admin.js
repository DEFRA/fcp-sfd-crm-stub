import Joi from 'joi'
import { getAll, getStats, reset } from '#/store/request-history.js'
import { resetEntities } from '#/store/entities.js'
import { getRules, resetFailureRules, setRules } from '#/store/failure-rules.js'

const HTTP_STATUS_OK = 200
const HTTP_STATUS_NO_CONTENT = 204
const HTTP_ERROR_MIN = 400
const HTTP_ERROR_MAX = 599
const MAX_DELAY_MS = 300000
const DEFAULT_ERROR_STATUS = 500
const MAX_RULE_COUNT = 100000

const failureRuleSchema = Joi.object({
  endpoint: Joi.string().pattern(/^\/stub(\/|$)/, { invert: true }).required(),
  method: Joi.string().uppercase().valid('GET', 'POST', 'PUT', 'PATCH', 'DELETE'),
  action: Joi.string().valid('error', 'delay', 'empty', 'timeout').required(),
  status: Joi.number().integer().min(HTTP_ERROR_MIN).max(HTTP_ERROR_MAX),
  ms: Joi.number().integer().min(0).max(MAX_DELAY_MS),
  body: Joi.any(),
  count: Joi.number().integer().min(1).max(MAX_RULE_COUNT)
}).custom((rule, helpers) => {
  if (rule.action === 'error' && rule.status === undefined) {
    rule.status = DEFAULT_ERROR_STATUS
  }
  if (rule.action === 'delay' && rule.ms === undefined) {
    return helpers.error('any.custom', { message: 'ms is required for delay rules' })
  }
  if (rule.action === 'empty' && rule.method && rule.method !== 'GET') {
    return helpers.error('any.custom', { message: 'empty rules must target GET requests' })
  }
  return rule
})

export const requestsGet = {
  method: 'GET',
  path: '/stub/requests',
  handler: (_request, h) => h.response(getAll({ since: new Date(0) })).code(HTTP_STATUS_OK)
}

export const statsGet = {
  method: 'GET',
  path: '/stub/stats',
  handler: (_request, h) => h.response(getStats()).code(HTTP_STATUS_OK)
}

export const configGet = {
  method: 'GET',
  path: '/stub/config',
  handler: (_request, h) => h.response({ rules: getRules() }).code(HTTP_STATUS_OK)
}

export const configPost = {
  method: 'POST',
  path: '/stub/config',
  options: {
    validate: {
      payload: Joi.object({
        rules: Joi.array().items(failureRuleSchema).required()
      })
    }
  },
  handler: (request, h) => {
    setRules(request.payload.rules)
    return h.response({ rules: getRules() }).code(HTTP_STATUS_OK)
  }
}

export const resetPost = {
  method: 'POST',
  path: '/stub/reset',
  handler: (_request, h) => {
    reset()
    resetEntities()
    resetFailureRules()
    return h.response().code(HTTP_STATUS_NO_CONTENT)
  }
}