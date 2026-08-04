import { describe, it, expect } from 'vitest';
import {
  indexToLetter,
  generateWaypointLabel,
  formatLabelWithAlias,
  normalizeSectionLabels,
  formatWaypointScrubberLabel
} from './waypointLabels';

describe('indexToLetter', () => {
  it('should convert single digit indices to letters A-Z', () => {
    expect(indexToLetter(0)).toBe('A');
    expect(indexToLetter(1)).toBe('B');
    expect(indexToLetter(2)).toBe('C');
    expect(indexToLetter(25)).toBe('Z');
  });

  it('should convert double digit indices to AA, AB, AZ, BA, etc', () => {
    expect(indexToLetter(26)).toBe('AA');
    expect(indexToLetter(27)).toBe('AB');
    expect(indexToLetter(28)).toBe('AC');
    expect(indexToLetter(51)).toBe('AZ');
    expect(indexToLetter(52)).toBe('BA');
    expect(indexToLetter(53)).toBe('BB');
    expect(indexToLetter(77)).toBe('BZ');
    expect(indexToLetter(78)).toBe('CA');
  });

  it('should handle large indices', () => {
    expect(indexToLetter(100)).toBe('CW');
    expect(indexToLetter(701)).toBe('ZZ');
  });

  it('should throw error for negative indices', () => {
    expect(() => indexToLetter(-1)).toThrow('Index must be non-negative');
  });
});

describe('generateWaypointLabel', () => {
  it('should generate labels with format S{number}-{letter}', () => {
    expect(generateWaypointLabel(1, 0)).toBe('S1-A');
    expect(generateWaypointLabel(1, 1)).toBe('S1-B');
    expect(generateWaypointLabel(2, 0)).toBe('S2-A');
    expect(generateWaypointLabel(2, 25)).toBe('S2-Z');
  });

  it('should handle double letter labels', () => {
    expect(generateWaypointLabel(3, 26)).toBe('S3-AA');
    expect(generateWaypointLabel(3, 27)).toBe('S3-AB');
    expect(generateWaypointLabel(1, 51)).toBe('S1-AZ');
  });

  it('should handle large section numbers', () => {
    expect(generateWaypointLabel(10, 0)).toBe('S10-A');
    expect(generateWaypointLabel(100, 5)).toBe('S100-F');
  });

  it('should throw error for invalid section numbers', () => {
    expect(() => generateWaypointLabel(0, 0)).toThrow('Section number must be at least 1');
    expect(() => generateWaypointLabel(-1, 0)).toThrow('Section number must be at least 1');
  });

  it('should throw error for invalid point indices', () => {
    expect(() => generateWaypointLabel(1, -1)).toThrow('Point index must be non-negative');
  });
});

describe('formatLabelWithAlias', () => {
  it('should return label only when displayName is undefined', () => {
    expect(formatLabelWithAlias('S1-A', undefined)).toBe('S1-A');
  });

  it('should return label only when displayName is empty string', () => {
    expect(formatLabelWithAlias('S1-A', '')).toBe('S1-A');
  });

  it('should return label only when displayName is whitespace', () => {
    expect(formatLabelWithAlias('S1-A', '   ')).toBe('S1-A');
  });

  it('should combine label with displayName using middle dot', () => {
    expect(formatLabelWithAlias('S1-A', 'Base')).toBe('S1-A · Base');
    expect(formatLabelWithAlias('S2-B', 'Checkpoint')).toBe('S2-B · Checkpoint');
    expect(formatLabelWithAlias('S3-AA', 'Final')).toBe('S3-AA · Final');
  });

  it('should handle displayName with special characters', () => {
    expect(formatLabelWithAlias('S1-A', 'Start Point!')).toBe('S1-A · Start Point!');
    expect(formatLabelWithAlias('S2-B', 'Punto-1')).toBe('S2-B · Punto-1');
  });

  it('should throw error when label is missing', () => {
    expect(() => formatLabelWithAlias('', 'Base')).toThrow('Label is required');
    expect(() => formatLabelWithAlias(undefined, 'Base')).toThrow('Label is required');
  });
});

describe('normalizeSectionLabels', () => {
  it('should generate id for points without id', () => {
    const sections = [
      {
        name: 'Section 1',
        points: [
          { x: 0, y: 0 },
          { x: 100, y: 100 }
        ]
      }
    ];

    const normalized = normalizeSectionLabels(sections);

    expect(normalized[0].points[0].id).toBeDefined();
    expect(normalized[0].points[0].id).toMatch(/^wp_[a-z0-9]+$/);
    expect(normalized[0].points[1].id).toBeDefined();
    expect(normalized[0].points[1].id).toMatch(/^wp_[a-z0-9]+$/);
    expect(normalized[0].points[0].id).not.toBe(normalized[0].points[1].id);
  });

  it('should preserve existing id', () => {
    const sections = [
      {
        name: 'Section 1',
        points: [
          { x: 0, y: 0, id: 'custom_id_123' }
        ]
      }
    ];

    const normalized = normalizeSectionLabels(sections);

    expect(normalized[0].points[0].id).toBe('custom_id_123');
  });

  it('should generate labels in correct format', () => {
    const sections = [
      {
        name: 'Section 1',
        points: [
          { x: 0, y: 0 },
          { x: 100, y: 100 },
          { x: 200, y: 200 }
        ]
      },
      {
        name: 'Section 2',
        points: [
          { x: 0, y: 0 },
          { x: 50, y: 50 }
        ]
      }
    ];

    const normalized = normalizeSectionLabels(sections);

    expect(normalized[0].points[0].label).toBe('S1-A');
    expect(normalized[0].points[1].label).toBe('S1-B');
    expect(normalized[0].points[2].label).toBe('S1-C');
    expect(normalized[1].points[0].label).toBe('S2-A');
    expect(normalized[1].points[1].label).toBe('S2-B');
  });

  it('should preserve existing labels', () => {
    const sections = [
      {
        name: 'Section 1',
        points: [
          { x: 0, y: 0, label: 'Custom-Label' }
        ]
      }
    ];

    const normalized = normalizeSectionLabels(sections);

    expect(normalized[0].points[0].label).toBe('Custom-Label');
  });

  it('should ensure displayName field exists', () => {
    const sections = [
      {
        name: 'Section 1',
        points: [
          { x: 0, y: 0 },
          { x: 100, y: 100, displayName: 'Base' }
        ]
      }
    ];

    const normalized = normalizeSectionLabels(sections);

    expect('displayName' in normalized[0].points[0]).toBe(true);
    expect(normalized[0].points[0].displayName).toBeUndefined();
    expect(normalized[0].points[1].displayName).toBe('Base');
  });

  it('should preserve other point properties', () => {
    const sections = [
      {
        name: 'Section 1',
        points: [
          { x: 10, y: 20, angle: 45, speed: 100 }
        ]
      }
    ];

    const normalized = normalizeSectionLabels(sections);

    expect(normalized[0].points[0].x).toBe(10);
    expect(normalized[0].points[0].y).toBe(20);
    expect(normalized[0].points[0].angle).toBe(45);
    expect(normalized[0].points[0].speed).toBe(100);
  });

  it('should handle sections without points', () => {
    const sections = [
      { name: 'Section 1', points: [] },
      { name: 'Section 2' }
    ];

    const normalized = normalizeSectionLabels(sections);

    expect(normalized[0].points).toEqual([]);
    expect(normalized[1].points).toBeUndefined();
  });

  it('should handle empty sections array', () => {
    const sections = [];
    const normalized = normalizeSectionLabels(sections);
    expect(normalized).toEqual([]);
  });

  it('should throw error for invalid input', () => {
    expect(() => normalizeSectionLabels(null)).toThrow('Sections must be an array');
    expect(() => normalizeSectionLabels(undefined)).toThrow('Sections must be an array');
    expect(() => normalizeSectionLabels('not an array')).toThrow('Sections must be an array');
  });

  it('should handle multiple sections with many points', () => {
    const sections = [
      {
        name: 'Section 1',
        points: Array.from({ length: 30 }, (_, i) => ({ x: i * 10, y: i * 10 }))
      }
    ];

    const normalized = normalizeSectionLabels(sections);

    expect(normalized[0].points[25].label).toBe('S1-Z');
    expect(normalized[0].points[26].label).toBe('S1-AA');
    expect(normalized[0].points[27].label).toBe('S1-AB');
  });
});

describe('formatWaypointScrubberLabel', () => {
  const sections = [
    {
      name: 'Sección 1',
      points: [
        { x: 0, y: 0, label: 'S1-A' },
        { x: 1, y: 1, label: 'S1-B', displayName: 'Base' },
      ],
    },
    {
      name: 'Sección 2',
      points: [{ x: 2, y: 2, label: 'S2-A' }],
    },
  ];

  it('returns Inicio for index 0', () => {
    expect(formatWaypointScrubberLabel(sections, 0)).toBe('Inicio');
  });

  it('returns S1-A for first waypoint', () => {
    expect(formatWaypointScrubberLabel(sections, 1)).toBe('S1-A');
  });

  it('includes alias when present', () => {
    expect(formatWaypointScrubberLabel(sections, 2)).toBe('S1-B · Base');
  });

  it('returns S2-A for third waypoint', () => {
    expect(formatWaypointScrubberLabel(sections, 3)).toBe('S2-A');
  });
});
