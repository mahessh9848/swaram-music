/**
 * Shared validation and normalization helpers for the Swaram API.
 */

const VALID_SOURCE_TYPES = new Set([
  'LOCAL_MP3',
  'YOUTUBE',
  'SPOTIFY',
  'DIRECT_AUDIO',
  'DEFAULT',
]);

/**
 * Normalize mood code variants (e.g. 'roadTrip', 'road-trip', 'road_trip')
 * to canonical uppercase Oracle MOOD_CODE format (e.g. 'ROAD_TRIP').
 */
function normalizeMoodCode(code) {
  if (typeof code !== 'string') return '';
  const trimmed = code.trim();
  if (!trimmed) return '';
  // Convert camelCase (e.g. roadTrip -> road_Trip) and hyphens/spaces to underscores
  return trimmed
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[-\s]+/g, '_')
    .toUpperCase();
}

/**
 * Parse a positive integer ID. Returns null if invalid.
 */
function parsePositiveInt(value) {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value > 0 ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^\d+$/.test(trimmed)) return null;
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

module.exports = {
  VALID_SOURCE_TYPES,
  normalizeMoodCode,
  parsePositiveInt,
};
