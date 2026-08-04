import { describe, it, expect } from "vitest";
import {
    calculateRouteInstructions,
    generatePlaybackActions,
    flattenSectionsToWaypoints,
} from "./pathCalculator";

describe("pathCalculator (real module)", () => {
    it("moves forward east", () => {
        const initialPose = { x: 100, y: 100, theta: 0 };
        const waypoints = [{ id: "p1", x: 200, y: 100 }];
        const { instructions, poses } = calculateRouteInstructions(initialPose, waypoints, 1);
        expect(instructions.some((i) => i.type === "MOVE")).toBe(true);
        expect(poses[poses.length - 1].x).toBeCloseTo(200, 5);
    });

    it("propagates pauseOnArrival into playback actions", () => {
        const sections = [
            {
                id: "sec_1",
                color: "#00f",
                points: [
                    { id: "p1", x: 200, y: 100, pauseOnArrival: true },
                    { id: "p2", x: 300, y: 100 },
                ],
            },
        ];
        const waypoints = flattenSectionsToWaypoints(sections);
        expect(waypoints[0].pauseOnArrival).toBe(true);
        expect(waypoints[1].pauseOnArrival).toBe(false);

        const actions = generatePlaybackActions({ x: 100, y: 100, theta: 0 }, waypoints, 1);
        const forP1 = actions.filter((a) => a.waypointId === "p1");
        expect(forP1.length).toBeGreaterThan(0);
        expect(forP1.every((a) => a.pauseOnArrival === true)).toBe(true);
    });
});
