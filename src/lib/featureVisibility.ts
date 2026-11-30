import { getItem, setItem, isDemoMode } from './storage'

/** Every feature that can be individually hidden from Settings. Add new keys here (and to
 * DEFAULT_VISIBILITY below) to plug a future feature (e.g. photo/meal log) into the same toggle
 * system without touching the read/write functions themselves. */
export type FeatureKey = 'prayer' | 'todos' | 'calendar'

const KEY = 'featureVisibility'

const DEFAULT_VISIBILITY: Record<FeatureKey, boolean> = {
  prayer: true,
  todos: true,
  calendar: true,
}

/** Features that can never be on in Demo Mode (no fixture data exists for them). */
export const DEMO_DISABLED_FEATURES: readonly FeatureKey[] = ['prayer']

/** Merges over DEFAULT_VISIBILITY rather than trusting getItem's fallback alone — same reasoning
 * as getDailyState: a stored blob from before a new FeatureKey existed is still valid JSON, so
 * without this merge a newly-added feature would resolve to `undefined` (falsy, but not `true`)
 * for anyone with an already-saved settings blob, instead of defaulting to visible. */
function getStoredVisibility(): Record<FeatureKey, boolean> {
  return { ...DEFAULT_VISIBILITY, ...getItem<Partial<Record<FeatureKey, boolean>>>(KEY, {}) }
}

/** What the app should actually show. In Demo Mode, DEMO_DISABLED_FEATURES are forced off
 * regardless of what's stored — applied at read time so a demo-namespace blob saved before this
 * rule existed can't switch them back on. */
export function getFeatureVisibility(): Record<FeatureKey, boolean> {
  const stored = getStoredVisibility()
  if (!isDemoMode()) return stored
  return DEMO_DISABLED_FEATURES.reduce((acc, key) => ({ ...acc, [key]: false }), stored)
}

export function setFeatureVisibility(key: FeatureKey, value: boolean): void {
  // Spread the stored values, not the demo-adjusted ones, so the read-time override is never persisted.
  setItem(KEY, { ...getStoredVisibility(), [key]: value })
}

export function isFeatureVisible(key: FeatureKey): boolean {
  return getFeatureVisibility()[key]
}
