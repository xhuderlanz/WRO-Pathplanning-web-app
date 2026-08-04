import { describe, it, expect, beforeEach, vi } from 'vitest';
import { loadAppPreferences, saveAppPreferences } from './appPreferencesStorage';

describe('appPreferencesStorage', () => {
  let localStorageMock;

  beforeEach(() => {
    // Create a fresh localStorage mock before each test
    localStorageMock = (() => {
      let store = {};
      return {
        getItem: vi.fn((key) => store[key] || null),
        setItem: vi.fn((key, value) => {
          store[key] = value.toString();
        }),
        clear: vi.fn(() => {
          store = {};
        })
      };
    })();

    global.localStorage = localStorageMock;
    
    // Clear console methods to avoid noise in tests
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  describe('loadAppPreferences', () => {
    it('should return default preferences when localStorage is empty', () => {
      const prefs = loadAppPreferences();
      
      expect(prefs).toEqual({ fontScale: 1 });
      expect(localStorageMock.getItem).toHaveBeenCalledWith('wro-planner-preferences');
    });

    it('should return stored preferences when they exist', () => {
      const storedPrefs = { fontScale: 1.15 };
      localStorageMock.setItem('wro-planner-preferences', JSON.stringify(storedPrefs));
      
      const prefs = loadAppPreferences();
      
      expect(prefs).toEqual({ fontScale: 1.15 });
    });

    it('should use default fontScale if stored value is missing', () => {
      localStorageMock.setItem('wro-planner-preferences', JSON.stringify({}));
      
      const prefs = loadAppPreferences();
      
      expect(prefs).toEqual({ fontScale: 1 });
    });

    it('should handle corrupted data gracefully', () => {
      localStorageMock.getItem.mockReturnValue('invalid-json{');
      
      const prefs = loadAppPreferences();
      
      expect(prefs).toEqual({ fontScale: 1 });
      expect(console.warn).toHaveBeenCalledWith(
        'Failed to load app preferences:',
        expect.any(Error)
      );
    });

    it('should handle localStorage errors gracefully', () => {
      localStorageMock.getItem.mockImplementation(() => {
        throw new Error('localStorage not available');
      });
      
      const prefs = loadAppPreferences();
      
      expect(prefs).toEqual({ fontScale: 1 });
      expect(console.warn).toHaveBeenCalledWith(
        'Failed to load app preferences:',
        expect.any(Error)
      );
    });

    it('should support all valid fontScale values', () => {
      const validScales = [0.9, 1, 1.15, 1.3];
      
      validScales.forEach(scale => {
        localStorageMock.clear();
        localStorageMock.setItem('wro-planner-preferences', JSON.stringify({ fontScale: scale }));
        
        const prefs = loadAppPreferences();
        expect(prefs.fontScale).toBe(scale);
      });
    });
  });

  describe('saveAppPreferences', () => {
    it('should save preferences to localStorage', () => {
      const preferences = { fontScale: 1.3 };
      
      saveAppPreferences(preferences);
      
      expect(localStorageMock.setItem).toHaveBeenCalledWith(
        'wro-planner-preferences',
        JSON.stringify(preferences)
      );
    });

    it('should handle localStorage save errors gracefully', () => {
      localStorageMock.setItem.mockImplementation(() => {
        throw new Error('QuotaExceededError');
      });
      
      const preferences = { fontScale: 1.15 };
      
      expect(() => saveAppPreferences(preferences)).not.toThrow();
      expect(console.error).toHaveBeenCalledWith(
        'Failed to save app preferences:',
        expect.any(Error)
      );
    });

    it('should save all fontScale values correctly', () => {
      const validScales = [0.9, 1, 1.15, 1.3];
      
      validScales.forEach(scale => {
        localStorageMock.clear();
        const preferences = { fontScale: scale };
        
        saveAppPreferences(preferences);
        
        const saved = JSON.parse(localStorageMock.setItem.mock.calls[localStorageMock.setItem.mock.calls.length - 1][1]);
        expect(saved.fontScale).toBe(scale);
      });
    });
  });

  describe('integration', () => {
    it('should save and load preferences correctly', () => {
      const preferences = { fontScale: 0.9 };
      
      saveAppPreferences(preferences);
      const loaded = loadAppPreferences();
      
      expect(loaded).toEqual(preferences);
    });
  });
});
