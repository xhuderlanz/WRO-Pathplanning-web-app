/**
 * @fileoverview App preferences storage for WRO Planner
 * Persists UI preferences like font scale in localStorage
 */

const STORAGE_KEY = 'wro-planner-preferences';

const DEFAULT_PREFERENCES = {
  fontScale: 1 // Normal
};

/**
 * Load app preferences from localStorage
 * @returns {Object} Preferences object with fontScale
 */
export function loadAppPreferences() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return { ...DEFAULT_PREFERENCES };
    const parsed = JSON.parse(stored);
    return {
      fontScale: parsed.fontScale ?? DEFAULT_PREFERENCES.fontScale
    };
  } catch (err) {
    console.warn('Failed to load app preferences:', err);
    return { ...DEFAULT_PREFERENCES };
  }
}

/**
 * Save app preferences to localStorage
 * @param {Object} preferences - Preferences to save
 */
export function saveAppPreferences(preferences) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
  } catch (err) {
    console.error('Failed to save app preferences:', err);
  }
}
