/**
 * Setup inside the pane: the person picks the environment and signs in. Pure parts only: the engine side is in
 * register.tsx.
 */

/** The PlatformNEX environments the pane offers, production first. */
export const ENVIRONMENTS = [
  { id: 'prod', label: 'Production', base: 'https://agentic-platformnex-portal.prod.ivedha.dev' },
  { id: 'dit2', label: 'dit2', base: 'https://agentic-platformnex-portal.dit2.ivedha.dev' },
] as const

/** `own` is the address set in the plugin's settings, when it is not one of the built-in ones. */
export type EnvironmentId = (typeof ENVIRONMENTS)[number]['id'] | 'own'
export type Environment = { id: EnvironmentId; label: string; base: string }

/** The environments the pane offers: the built-in ones, plus the configured address (already checked) when it is another one. */
export function environmentsFor(configured: string | undefined): readonly Environment[] {
  if (configured === undefined || ENVIRONMENTS.some(e => e.base === configured)) return ENVIRONMENTS

  return [...ENVIRONMENTS, { id: 'own', label: configured.replace(/^https:\/\//, ''), base: configured }]
}

/** Which offered environment an address is, or undefined for another one. */
export const environmentOf = (base: string | undefined, offered: readonly Environment[] = ENVIRONMENTS): EnvironmentId | undefined => offered.find(e => e.base === base)?.id

export const baseOf = (id: EnvironmentId, offered: readonly Environment[] = ENVIRONMENTS): string => offered.find(e => e.id === id)?.base ?? ENVIRONMENTS[0].base
