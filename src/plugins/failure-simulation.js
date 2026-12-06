import { matchRule } from '#/store/failure-rules.js'
import { recordRequest } from '#/common/helpers/record-request.js'

const NEVER_RESOLVES = () => new Promise(() => {})
const DEFAULT_ERROR_STATUS = 500
const HTTP_STATUS_OK = 200
const STUB_ADMIN_PREFIX = '/stub/'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export const failureSimulation = {
  plugin: {
    name: 'failure-simulation',
    register: (server, _options) => {
      server.ext('onPreHandler', async (request, h) => {
        if (request.path.startsWith(STUB_ADMIN_PREFIX)) {
          return h.continue
        }

        const rule = matchRule(request)
        if (!rule) {
          return h.continue
        }

        const remainingCount = rule.count === undefined
          ? 'persistent'
          : String(rule.count)

        request.logger.info({
          event: {
            type: 'failure_simulation',
            action: rule.action,
            category: 'stub',
            reference: rule.endpoint,
            outcome: 'unknown',
            reason: remainingCount
          },
          tenant: {
            message: `rule=${rule.action} endpoint=${rule.endpoint} remainingCount=${remainingCount}`
          }
        }, 'Stub failure rule matched')

        if (rule.action === 'delay') {
          await sleep(rule.ms)
          return h.continue
        }

        if (rule.action === 'empty') {
          recordRequest(request, HTTP_STATUS_OK)
          return h.response({ value: [] }).code(HTTP_STATUS_OK).takeover()
        }

        if (rule.action === 'timeout') {
          await NEVER_RESOLVES()
          return h.continue
        }

        const status = rule.status ?? DEFAULT_ERROR_STATUS
        recordRequest(request, status)
        return h.response(rule.body ?? { message: 'Simulated stub error' }).code(status).takeover()
      })
    }
  }
}
