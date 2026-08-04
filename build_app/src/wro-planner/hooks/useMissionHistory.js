/**
 * @fileoverview React hook wrapping mission history for sections + initialPose.
 */

import { useCallback, useMemo, useRef, useState } from 'react';
import {
  createHistoryState,
  pushSnapshot,
  replacePresent,
  replaceHistory,
  undo as undoState,
  redo as redoState,
  canUndo as canUndoState,
  canRedo as canRedoState,
  beginTransaction as beginTxnState,
  commitTransaction as commitTxnState,
  cancelTransaction as cancelTxnState,
  cloneSnapshot,
} from '../domain/missionHistory';

/**
 * @param {{sections: Array, initialPose: Object}} initial
 */
export function useMissionHistory(initial) {
  const [history, setHistory] = useState(() =>
    createHistoryState({
      sections: initial.sections,
      initialPose: initial.initialPose,
    })
  );

  // Keep a ref for sync reads inside event handlers / transactions
  const historyRef = useRef(history);
  historyRef.current = history;

  const sections = history.present.sections;
  const initialPose = history.present.initialPose;
  const canUndo = canUndoState(history);
  const canRedo = canRedoState(history);

  const getSnapshot = useCallback(
    () => cloneSnapshot(historyRef.current.present),
    []
  );

  /**
   * Apply an update and record history (unless record:false or inside open txn).
   * @param {Object|Function} nextOrUpdater - next snapshot or (prev) => next
   * @param {{record?: boolean}} [opts]
   */
  const applyUpdate = useCallback((nextOrUpdater, opts = {}) => {
    const { record = true } = opts;
    setHistory((prev) => {
      const current = prev.present;
      const nextRaw =
        typeof nextOrUpdater === 'function'
          ? nextOrUpdater(cloneSnapshot(current))
          : nextOrUpdater;
      const next = {
        sections: nextRaw.sections ?? current.sections,
        initialPose: nextRaw.initialPose ?? current.initialPose,
      };

      // Mid-transaction or explicit no-record: just replace present
      if (prev.transaction || record === false) {
        return replacePresent(prev, next);
      }
      return pushSnapshot(prev, next);
    });
  }, []);

  /**
   * Compatibility setter for sections only (records history unless silent).
   */
  const setSections = useCallback((updater, opts = {}) => {
    applyUpdate((prev) => {
      const sectionsNext =
        typeof updater === 'function' ? updater(prev.sections) : updater;
      return { ...prev, sections: sectionsNext };
    }, opts);
  }, [applyUpdate]);

  /**
   * Compatibility setter for initialPose only.
   */
  const setInitialPose = useCallback((updater, opts = {}) => {
    applyUpdate((prev) => {
      const poseNext =
        typeof updater === 'function' ? updater(prev.initialPose) : updater;
      return { ...prev, initialPose: poseNext };
    }, opts);
  }, [applyUpdate]);

  const beginTransaction = useCallback((key = 'default') => {
    setHistory((prev) => beginTxnState(prev, key));
  }, []);

  const commitTransaction = useCallback(() => {
    setHistory((prev) => commitTxnState(prev));
  }, []);

  const cancelTransaction = useCallback(() => {
    setHistory((prev) => cancelTxnState(prev));
  }, []);

  const undo = useCallback(() => {
    setHistory((prev) => undoState(prev));
  }, []);

  const redo = useCallback(() => {
    setHistory((prev) => redoState(prev));
  }, []);

  const clearHistory = useCallback((nextPresent) => {
    setHistory(() =>
      replaceHistory(
        nextPresent ?? historyRef.current.present
      )
    );
  }, []);

  /** Replace mission state and clear history (import / unit change). */
  const replaceMissionState = useCallback((nextPresent) => {
    setHistory(() => replaceHistory(nextPresent));
  }, []);

  return useMemo(
    () => ({
      sections,
      initialPose,
      setSections,
      setInitialPose,
      applyUpdate,
      beginTransaction,
      commitTransaction,
      cancelTransaction,
      undo,
      redo,
      canUndo,
      canRedo,
      clearHistory,
      replaceMissionState,
      getSnapshot,
      isInTransaction: Boolean(history.transaction),
    }),
    [
      sections,
      initialPose,
      setSections,
      setInitialPose,
      applyUpdate,
      beginTransaction,
      commitTransaction,
      cancelTransaction,
      undo,
      redo,
      canUndo,
      canRedo,
      clearHistory,
      replaceMissionState,
      getSnapshot,
      history.transaction,
    ]
  );
}

export default useMissionHistory;
