import { expect, test } from 'claude-code/testing'

import { ENVIRONMENTS, baseOf, environmentOf, environmentsFor } from '../hooks/setup'

test('offers production first and knows the saved address', () => {
  expect(ENVIRONMENTS[0].id).toBe('prod')
  expect(environmentOf('https://agentic-platformnex-portal.dit2.ivedha.dev')).toBe('dit2')
  expect(environmentOf('https://elsewhere.example')).toBeUndefined()
  expect(baseOf('prod')).toBe('https://agentic-platformnex-portal.prod.ivedha.dev')
})

test('offers the configured address too when it is another one, instead of falling back to production', () => {
  const OWN = 'https://portal.other.example'
  const offered = environmentsFor(OWN)
  expect(offered.map(e => e.id)).toEqual(['prod', 'dit2', 'own'])
  expect(environmentOf(OWN, offered)).toBe('own')
  expect(baseOf('own', offered)).toBe(OWN)
  expect(offered[2]?.label).toBe('portal.other.example')
  expect(environmentsFor(ENVIRONMENTS[1].base)).toBe(ENVIRONMENTS)
  expect(environmentsFor(undefined)).toBe(ENVIRONMENTS)
})
