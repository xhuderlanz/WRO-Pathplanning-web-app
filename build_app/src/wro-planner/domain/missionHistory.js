/**
 * @fileoverview Pure mission history helpers for undo/redo (v1.0.5).
 * Snapshot unit: { sections, initialPose }
 */

export const MAX_HISTORY = 50;

/**
 * Deep-clone a mission snapshot.
 * @param {{sections: Array, initialPose: Object}} snapshot
 */
export function cloneSnapshot(snapshot) {
  if (typeof structuredClone === 'function') {
    return structuredClone(snapshot);
  }
  return JSON.parse(JSON.stringify(snapshot));
}

/**
 * Structural equality via JSON (sufficient for mission state).
 */
export function snapshotsEqual(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

/**
 * Create empty history state around a present snapshot.
 * @param {{sections: Array, initialPose: Object}} present
 */
export function createHistoryState(present) {
  return {
    past: [],
    present: cloneSnapshot(present),
    future: [],
    transaction: null, // { before, key } | null
  };
}

/**
 * Push present onto past and set new present. Clears future.
 * No-op if snapshot equals present.
 */
export function pushSnapshot(state, nextPresent) {
  const next = cloneSnapshot(nextPresent);
  if (snapshotsEqual(state.present, next)) {
    return state;
  }
  const past = [...state.past, cloneSnapshot(state.present)];
  const trimmed =
    past.length > MAX_HISTORY ? past.slice(past.length - MAX_HISTORY) : past;
  return {
    ...state,
    past: trimmed,
    present: next,
    future: [],
  };
}

/**
 * Replace present without recording history (e.g. mid-transaction updates).
 */
export function replacePresent(state, nextPresent) {
  return {
    ...state,
    present: cloneSnapshot(nextPresent),
  };
}

/**
 * Replace entire history (import / unit change).
 */
export function replaceHistory(present) {
  return createHistoryState(present);
}

export function canUndo(state) {
  return state.past.length > 0;
}

export function canRedo(state) {
  return state.future.length > 0;
}

export function undo(state) {
  if (!canUndo(state)) return state;
  const past = [...state.past];
  const previous = past.pop();
  return {
    ...state,
    past,
    present: cloneSnapshot(previous),
    future: [cloneSnapshot(state.present), ...state.future],
    transaction: null,
  };
}

export function redo(state) {
  if (!canRedo(state)) return state;
  const [next, ...rest] = state.future;
  return {
    ...state,
    past: [...state.past, cloneSnapshot(state.present)],
    present: cloneSnapshot(next),
    future: rest,
    transaction: null,
  };
}

/**
 * Begin a transaction: remember state before continuous edits.
 * Nested begin with same key is ignored; different key commits previous first.
 */
export function beginTransaction(state, key = 'default') {
  if (state.transaction) {
    if (state.transaction.key === key) return state;
    // Commit previous transaction before starting a new one
    state = commitTransaction(state);
  }
  return {
    ...state,
    transaction: {
      key,
      before: cloneSnapshot(state.present),
    },
  };
}

/**
 * Commit transaction: push one history entry from before → present.
 */
export function commitTransaction(state) {
  if (!state.transaction) return state;
  const { before } = state.transaction;
  const cleared = { ...state, transaction: null };
  if (snapshotsEqual(before, cleared.present)) {
    return cleared;
  }
  const past = [...cleared.past, before];
  const trimmed =
    past.length > MAX_HISTORY ? past.slice(past.length - MAX_HISTORY) : past;
  return {
    ...cleared,
    past: trimmed,
    future: [],
  };
}

/**
 * Cancel transaction: restore present to before.
 */
export function cancelTransaction(state) {
  if (!state.transaction) return state;
  return {
    ...state,
    present: cloneSnapshot(state.transaction.before),
    transaction: null,
  };
}
