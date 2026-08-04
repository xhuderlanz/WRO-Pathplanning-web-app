/**
 * Robot configuration storage utilities.
 * Persists robot dimensions to localStorage for future use (collisions, etc).
 */

const STORAGE_KEY = 'wro_robot_config';
const CONFIG_VERSION = 3;

/**
 * Returns the default robot configuration.
 * Values match DEFAULT_ROBOT from constants.js.
 */
export const getDefaultRobotConfig = () => ({
    version: CONFIG_VERSION,
    length: 20,      // cm
    width: 18,       // cm
    wheelOffset: 10, // cm (optional, distance from front to wheel axis)
    initialTheta: 0, // radians (real initial heading)
    color: '#0ea5e9'
});

/**
 * Loads robot configuration from localStorage.
 * Returns null if no config exists or if version mismatch.
 */
export const loadRobotConfig = () => {
    try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (!stored) return null;

        const config = JSON.parse(stored);

        // Versions 1–2 can be migrated safely (missing initialTheta and/or color).
        if (config.version !== 1 && config.version !== 2 && config.version !== CONFIG_VERSION) {
            return null;
        }

        // Validate required fields
        if (typeof config.length !== 'number' || typeof config.width !== 'number') {
            return null;
        }

        const defaults = getDefaultRobotConfig();
        return {
            ...defaults,
            ...config,
            version: CONFIG_VERSION,
            initialTheta: typeof config.initialTheta === 'number' ? config.initialTheta : 0,
            color: typeof config.color === 'string' && config.color.startsWith('#')
                ? config.color.slice(0, 7)
                : defaults.color
        };
    } catch (err) {
        console.warn('Failed to load robot config from localStorage:', err);
        return null;
    }
};

/**
 * Saves robot configuration to localStorage.
 * @param {Object} config - Robot config { length, width, wheelOffset?, initialTheta?, color? }
 */
export const saveRobotConfig = (config) => {
    try {
        const toSave = {
            version: CONFIG_VERSION,
            length: config.length,
            width: config.width,
        };

        // Include wheelOffset only if provided
        if (typeof config.wheelOffset === 'number') {
            toSave.wheelOffset = config.wheelOffset;
        }
        if (typeof config.initialTheta === 'number') {
            toSave.initialTheta = config.initialTheta;
        }
        if (typeof config.color === 'string' && config.color.startsWith('#')) {
            toSave.color = config.color.slice(0, 7);
        }

        localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
    } catch (err) {
        console.warn('Failed to save robot config to localStorage:', err);
    }
};
