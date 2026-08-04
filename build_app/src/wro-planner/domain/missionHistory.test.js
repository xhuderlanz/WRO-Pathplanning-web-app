import { describe, it, expect } from 'vitest';
import {
  MAX_HISTORY,
  createHistoryState,
  pushSnapshot,
  replacePresent,
  replaceHistory,
  undo,
  redo,
  canUndo,
  canRedo,
  beginTransaction,
  commitTransaction,
  cancelTransaction,
  snapshotsEqual,
  cloneSnapshot,
} from './missionHistory';

const pose = (x = 0, y = 0, theta = 0) => ({ x, y, theta });
const snap = (n, x = 0) => ({
  sections: [{ id: `s${n}`, name: `Sección ${n}`, points: [{ x, y: 0 }], actions: [] }],
  initialPose: pose(x, 0, 0),
});

describe('missionHistory', () => {
  it('clones snapshots independently', () => {
    const a = snap(1, 10);
    const b = cloneSnapshot(a);
    b.sections[0].points[0].x = 99;
    expect(a.sections[0].points[0].x).toBe(10);
  });

  it('push → undo restores previous; redo restores next', () => {
    let h = createHistoryState(snap(1, 1));
    h = pushSnapshot(h, snap(1, 2));
    h = pushSnapshot(h, snap(1, 3));
    expect(h.present.initialPose.x).toBe(3);
    expect(canUndo(h)).toBe(true);

    h = undo(h);
    expect(h.present.initialPose.x).toBe(2);
    expect(canRedo(h)).toBe(true);

    h = redo(h);
    expect(h.present.initialPose.x).toBe(3);
  });

  it('new edit after undo clears redo branch', () => {
    let h = createHistoryState(snap(1, 1));
    h = pushSnapshot(h, snap(1, 2));
    h = pushSnapshot(h, snap(1, 3));
    h = undo(h);
    expect(canRedo(h)).toBe(true);
    h = pushSnapshot(h, snap(1, 9));
    expect(canRedo(h)).toBe(false);
    expect(h.present.initialPose.x).toBe(9);
  });

  it('respects MAX_HISTORY FIFO', () => {
    let h = createHistoryState(snap(1, 0));
    for (let i = 1; i <= MAX_HISTORY + 5; i++) {
      h = pushSnapshot(h, snap(1, i));
    }
    expect(h.past.length).toBe(MAX_HISTORY);
    // Oldest should have been dropped (x=0 present start, then 1..)
    expect(h.past[0].initialPose.x).toBe(5); // 0..5 dropped? start 0, push 1..55 → past has 55 entries trimmed to 50 = x=5..54, present=55
    expect(h.present.initialPose.x).toBe(MAX_HISTORY + 5);
  });

  it('no-op push does not grow history', () => {
    let h = createHistoryState(snap(1, 1));
    h = pushSnapshot(h, snap(1, 1));
    expect(h.past.length).toBe(0);
    expect(snapshotsEqual(h.present, snap(1, 1))).toBe(true);
  });

  it('transaction produces a single undo step', () => {
    let h = createHistoryState(snap(1, 1));
    h = beginTransaction(h, 'drag');
    h = replacePresent(h, snap(1, 2));
    h = replacePresent(h, snap(1, 3));
    h = replacePresent(h, snap(1, 4));
    h = commitTransaction(h);
    expect(h.past.length).toBe(1);
    expect(h.present.initialPose.x).toBe(4);
    h = undo(h);
    expect(h.present.initialPose.x).toBe(1);
  });

  it('cancelTransaction restores before state', () => {
    let h = createHistoryState(snap(1, 1));
    h = beginTransaction(h, 'draw');
    h = replacePresent(h, snap(1, 99));
    h = cancelTransaction(h);
    expect(h.present.initialPose.x).toBe(1);
    expect(h.past.length).toBe(0);
    expect(h.transaction).toBeNull();
  });

  it('replaceHistory clears past and future', () => {
    let h = createHistoryState(snap(1, 1));
    h = pushSnapshot(h, snap(1, 2));
    h = undo(h);
    h = replaceHistory(snap(1, 50));
    expect(h.past.length).toBe(0);
    expect(h.future.length).toBe(0);
    expect(h.present.initialPose.x).toBe(50);
  });
});
