/**
 * @fileoverview Waypoint label generation for WRO Planner
 * Generates automatic labels in format S{sectionNumber}-{letter}
 */

import { uid } from './constants';

/**
 * Converts a 0-based index to a letter (A-Z, then AA, AB, ...)
 * @param {number} index - 0-based index
 * @returns {string} Letter(s)
 * @example
 *   indexToLetter(0)  => "A"
 *   indexToLetter(25) => "Z"
 *   indexToLetter(26) => "AA"
 *   indexToLetter(27) => "AB"
 */
export function indexToLetter(index) {
  if (index < 0) {
    throw new Error('Index must be non-negative');
  }
  
  if (index < 26) {
    // Single letter: A-Z
    return String.fromCharCode(65 + index);
  }
  
  // Double letter: AA, AB, ..., AZ, BA, BB, ...
  const firstLetter = String.fromCharCode(65 + Math.floor((index - 26) / 26));
  const secondLetter = String.fromCharCode(65 + ((index - 26) % 26));
  return firstLetter + secondLetter;
}

/**
 * Generates automatic label for a waypoint
 * @param {number} sectionNumber - 1-based section number
 * @param {number} pointIndex - 0-based point index within section
 * @returns {string} Label like "S1-A"
 * @example
 *   generateWaypointLabel(1, 0)  => "S1-A"
 *   generateWaypointLabel(2, 25) => "S2-Z"
 *   generateWaypointLabel(3, 26) => "S3-AA"
 */
export function generateWaypointLabel(sectionNumber, pointIndex) {
  if (sectionNumber < 1) {
    throw new Error('Section number must be at least 1');
  }
  if (pointIndex < 0) {
    throw new Error('Point index must be non-negative');
  }
  
  const letter = indexToLetter(pointIndex);
  return `S${sectionNumber}-${letter}`;
}

/**
 * Formats label with optional alias
 * @param {string} label - Base label like "S1-A"
 * @param {string|undefined} displayName - Optional alias
 * @returns {string} Formatted label like "S1-A · Base" or "S1-A"
 * @example
 *   formatLabelWithAlias("S1-A", "Base")      => "S1-A · Base"
 *   formatLabelWithAlias("S1-A", undefined)   => "S1-A"
 *   formatLabelWithAlias("S1-A", "")          => "S1-A"
 */
export function formatLabelWithAlias(label, displayName) {
  if (!label) {
    throw new Error('Label is required');
  }
  
  if (displayName && displayName.trim() !== '') {
    return `${label} · ${displayName}`;
  }
  
  return label;
}

/**
 * Ensures all points in sections have stable id, label, and displayName fields
 * @param {Array} sections - Array of sections with points
 * @returns {Array} Sections with normalized points
 * @example
 *   normalizeSectionLabels([
 *     { name: "Section 1", points: [{ x: 0, y: 0 }] }
 *   ])
 *   => [
 *     { 
 *       name: "Section 1", 
 *       points: [{ 
 *         x: 0, 
 *         y: 0, 
 *         id: "wp_abc123", 
 *         label: "S1-A", 
 *         displayName: undefined 
 *       }] 
 *     }
 *   ]
 */
export function normalizeSectionLabels(sections) {
  if (!Array.isArray(sections)) {
    throw new Error('Sections must be an array');
  }
  
  return sections.map((section, sectionIndex) => {
    const sectionNumber = sectionIndex + 1; // 1-based section number
    
    if (!section.points || !Array.isArray(section.points)) {
      return section;
    }
    
    const normalizedPoints = section.points.map((point, pointIndex) => {
      const normalizedPoint = { ...point };
      
      // Ensure stable id
      if (!normalizedPoint.id) {
        normalizedPoint.id = uid('wp');
      }
      
      // Ensure label
      if (!normalizedPoint.label) {
        normalizedPoint.label = generateWaypointLabel(sectionNumber, pointIndex);
      }
      
      // Ensure displayName field exists (can be undefined)
      if (!('displayName' in normalizedPoint)) {
        normalizedPoint.displayName = undefined;
      }
      
      return normalizedPoint;
    });
    
    return {
      ...section,
      points: normalizedPoints
    };
  });
}

/**
 * Scrubber label for a waypoint index.
 * Index 0 = "Inicio"; 1..N = label of the Nth waypoint in flatten order.
 * @param {Array} sections
 * @param {number} waypointIndex
 * @returns {string}
 */
export function formatWaypointScrubberLabel(sections, waypointIndex) {
  if (!waypointIndex || waypointIndex <= 0) {
    return 'Inicio';
  }

  let global = 0;
  const list = Array.isArray(sections) ? sections : [];
  for (let si = 0; si < list.length; si++) {
    const pts = list[si]?.points ?? [];
    for (let pi = 0; pi < pts.length; pi++) {
      global += 1;
      if (global === waypointIndex) {
        const code = pts[pi]?.label || generateWaypointLabel(si + 1, pi);
        return formatLabelWithAlias(code, pts[pi]?.displayName);
      }
    }
  }

  // Past the end: show last waypoint label if any
  if (global > 0) {
    return formatWaypointScrubberLabel(sections, global);
  }
  return 'Inicio';
}
