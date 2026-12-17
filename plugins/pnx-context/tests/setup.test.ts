import { expect, test } from 'claude-code/testing'

import { ENVIRONMENTS, apiKeysUrl, baseOf, configureInput, environmentOf, environmentsFor, extractKey } from '../hooks/setup'

test('takes the pnx_ key out of whatever was pasted, and nothing else', () => {
  expect(extractKey('pnx_09e7126f_abcDEF-123_xyz')).toBe('pnx_09e7126f_abcDEF-123_xyz')
  expect(extractKey('  "pnx_09e7126f_abcDEF-123_xyz"\n')).toBe('pnx_09e7126f_abcDEF-123_xyz')
  expect(extractKey('Key: pnx_09e7126f_abcDEF-123_xyz (shown once)')).toBe('pnx_09e7126f_abcDEF-123_xyz')
  expect(extractKey('')).toBeUndefined()
  expect(extractKey('*')).toBeUndefined()
  expect(extractKey('pnx_short')).toBeUndefined()
})

test('offers production first, knows the saved address, and links the API keys page', () => {
  expect(ENVIRONMENTS[0].id).toBe('prod')
  expect(environmentOf('https://agentic-platformnex-portal.dit2.ivedha.dev')).toBe('dit2')
  expect(environmentOf('https://elsewhere.example')).toBeUndefined()
  expect(apiKeysUrl(baseOf('prod'))).toBe('https://agentic-platformnex-portal.prod.ivedha.dev/account/api-keys')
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

test('saves exactly the key and the address', () => {
  expect(JSON.parse(configureInput('pnx_k', 'https://h'))).toEqual({ apiKey: 'pnx_k', baseUrl: 'https://h' })
})
