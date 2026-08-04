import { describe, it, expect } from "vitest";
import {
    buildPlaybackTimeline,
    shouldPauseAfterAction,
    findTimelineIndexForAction,
    progressFromWaypointIndex,
} from "./playbackTimeline";
import { applySingleAction, computePoseAtActionIndex } from "./geometry";

const identity = (u) => u;

describe("applySingleAction / computePoseAtActionIndex", () => {
    it("applies rotate and move", () => {
        const start = { x: 0, y: 0, theta: 0 };
        const afterRotate = applySingleAction(start, { type: "rotate", angle: 90 }, identity);
        expect(afterRotate.theta).toBeCloseTo(Math.PI / 2, 5);

        const afterMove = applySingleAction(afterRotate, { type: "move", distance: 100 }, identity);
        expect(afterMove.x).toBeCloseTo(0, 5);
        expect(afterMove.y).toBeCloseTo(100, 5);
    });

    it("computes partial pose along a move", () => {
        const start = { x: 0, y: 0, theta: 0 };
        const actions = [{ type: "move", distance: 100, waypointId: "a" }];
        const mid = computePoseAtActionIndex(actions, start, 0, 0.5, identity);
        expect(mid.x).toBeCloseTo(50, 5);
        expect(mid.y).toBeCloseTo(0, 5);
    });
});

describe("buildPlaybackTimeline", () => {
    it("groups actions by waypointId", () => {
        const start = { x: 0, y: 0, theta: 0 };
        const actions = [
            { type: "rotate", angle: 90, waypointId: "w1", sectionId: "s1" },
            { type: "move", distance: 100, waypointId: "w1", sectionId: "s1", pauseOnArrival: true },
            { type: "move", distance: 50, waypointId: "w2", sectionId: "s1" },
        ];
        const tl = buildPlaybackTimeline(actions, start, identity);
        expect(tl).toHaveLength(2);
        expect(tl[0].actionStart).toBe(0);
        expect(tl[0].actionEnd).toBe(1);
        expect(tl[0].pauseOnArrival).toBe(true);
        expect(tl[0].poseAfter.y).toBeCloseTo(100, 5);
        expect(tl[1].actionStart).toBe(2);
        expect(tl[1].actionEnd).toBe(2);
        expect(tl[1].pauseOnArrival).toBe(false);
    });

    it("shouldPauseAfterAction respects global and per-waypoint flags", () => {
        const start = { x: 0, y: 0, theta: 0 };
        const actions = [
            { type: "rotate", angle: 0, waypointId: "w1" },
            { type: "move", distance: 10, waypointId: "w1", pauseOnArrival: true },
            { type: "move", distance: 10, waypointId: "w2" },
        ];
        const tl = buildPlaybackTimeline(actions, start, identity);
        expect(shouldPauseAfterAction(tl, 0, false)).toBe(false); // mid-waypoint
        expect(shouldPauseAfterAction(tl, 1, false)).toBe(true); // end of w1 with flag
        expect(shouldPauseAfterAction(tl, 2, false)).toBe(false);
        expect(shouldPauseAfterAction(tl, 2, true)).toBe(true); // global auto-pause
    });

    it("findTimelineIndexForAction and progress helpers", () => {
        const tl = [
            { actionStart: 0, actionEnd: 1 },
            { actionStart: 2, actionEnd: 2 },
        ];
        expect(findTimelineIndexForAction(tl, 0)).toBe(0);
        expect(findTimelineIndexForAction(tl, 2)).toBe(1);
        expect(progressFromWaypointIndex(0, 2)).toBe(0);
        expect(progressFromWaypointIndex(2, 2)).toBe(1);
    });
});
