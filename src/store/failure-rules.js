const rules = []

const cloneRule = (rule) => ({ ...rule })

/**
 * Replaces the active failure rules.
 * @param {Array<object>} nextRules
 */
export function setRules(nextRules) {
  rules.splice(0, rules.length, ...nextRules.map(cloneRule))
}

/**
 * Returns copies of the active failure rules.
 * @returns {Array<object>}
 */
export function getRules() {
  return rules.map(cloneRule)
}

/**
 * Finds and consumes a matching failure rule.
 * Counted rules fire only for their remaining number of matches.
 * @param {object} request
 * @param {string} request.method
 * @param {string} request.path
 * @returns {object|null}
 */
export function matchRule({ method, path }) {
  const ruleIndex = rules.findIndex((rule) => {
    const methodMatches = rule.method === undefined || rule.method === method.toUpperCase()
    return methodMatches && rule.endpoint === path
  })

  if (ruleIndex === -1) {
    return null
  }

  const matchedRule = cloneRule(rules[ruleIndex])

  if (matchedRule.count !== undefined) {
    matchedRule.count -= 1

    if (matchedRule.count === 0) {
      rules.splice(ruleIndex, 1)
    } else {
      rules[ruleIndex].count = matchedRule.count
    }
  }

  return matchedRule
}

/** Clears all failure rules. */
export function resetFailureRules() {
  rules.length = 0
}
