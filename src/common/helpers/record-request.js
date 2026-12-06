import { record } from '#/store/request-history.js'
import { parseChangesetRequest } from '#/utils/odata-batch.js'

const NOT_REPORTED = null

// A $batch route keeps its payload as a raw Buffer; history records its parsed parts instead.
function toRequestBody(request) {
  if (!Buffer.isBuffer(request.payload)) {
    return request.payload ?? null
  }

  const { parts } = parseChangesetRequest(
    request.headers['content-type'],
    request.payload.toString('utf8')
  )

  return parts
    ? { parts: parts.map((part) => ({ ...part, responseStatus: NOT_REPORTED })) }
    : null
}

/**
 * Records a CRM request in the stub's request history.
 * @param {import('@hapi/hapi').Request} request - the handled request
 * @param {number} responseStatus - the HTTP status returned to the caller
 */
export function recordRequest(request, responseStatus) {
  record({
    method: request.method.toUpperCase(),
    endpoint: request.path,
    route: request.route.path,
    requestBody: toRequestBody(request),
    responseStatus
  })
}
