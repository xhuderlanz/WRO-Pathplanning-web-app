/**
 * @fileoverview Pure playback timeline helpers for seek / step / pause-on-waypoint.
 *
 * Contract (v1.0.2):
 * - A "step" is a complete waypoint (all actions sharing the same waypointId).
 * - Timeline entries: { waypointId, sectionId, actionStart, actionEnd, poseAfter, pauseOnArrival }
 * - Playback phases: idle | running | paused | finished | scrubbing
 *
 * @module playbackTimeline
 */

import { applySingleAction, computePoseAtActionIndex } from "./geometry";

export { applySingleAction, computePoseAtActionIndex };

/**
 * Group contiguous actions that share the same waypointId into timeline entries.
 * Actions without waypointId each become their own entry.
 *
 * @param {Array} actions
 * @param {{x:number,y:number,theta:number}} startPose
 * @param {(u:number)=>number} unitToPx
 * @returns {Array<{waypointId:string|null,sectionId:string|null,actionStart:number,actionEnd:number,poseAfter:object,pauseOnArrival:boolean}>}
 */
export function buildPlaybackTimeline(actions, startPose, unitToPx = (u) => u) {
    const list = actions || [];
    if (list.length === 0) return [];

    const entries = [];
    let pose = { ...startPose };
    let i = 0;

    while (i < list.length) {
        const first = list[i];
        const wpId = first.waypointId ?? null;
        const actionStart = i;
        let actionEnd = i;

        while (
            actionEnd + 1 < list.length &&
            wpId != null &&
            list[actionEnd + 1].waypointId === wpId
        ) {
            actionEnd++;
        }

        for (let j = actionStart; j <= actionEnd; j++) {
            pose = applySingleAction(pose, list[j], unitToPx);
        }

        let pauseOnArrival = false;
        for (let j = actionStart; j <= actionEnd; j++) {
            if (list[j].pauseOnArrival) pauseOnArrival = true;
        }

        entries.push({
            waypointId: wpId,
            sectionId: first.sectionId ?? null,
            actionStart,
            actionEnd,
            poseAfter: { ...pose },
            pauseOnArrival,
        });

        i = actionEnd + 1;
    }

    return entries;
}

/**
 * Find timeline entry index that contains the given action index.
 * @param {Array} timeline
 * @param {number} actionIndex
 * @returns {number}
 */
export function findTimelineIndexForAction(timeline, actionIndex) {
    if (!timeline?.length) return -1;
    for (let i = 0; i < timeline.length; i++) {
        const e = timeline[i];
        if (actionIndex >= e.actionStart && actionIndex <= e.actionEnd) return i;
    }
    if (actionIndex > timeline[timeline.length - 1].actionEnd) {
        return timeline.length - 1;
    }
    return -1;
}

/**
 * Auto-pause after completing the last action of a waypoint group.
 * @param {Array} timeline
 * @param {number} completedActionIndex
 * @param {boolean} globalAutoPause
 */
export function shouldPauseAfterAction(timeline, completedActionIndex, globalAutoPause = false) {
    if (!timeline?.length) return false;
    const entry = timeline.find(
        (e) => completedActionIndex >= e.actionStart && completedActionIndex === e.actionEnd
    );
    if (!entry) return false;
    return Boolean(globalAutoPause || entry.pauseOnArrival);
}

/**
 * @param {number} waypointIndex - completed waypoints (0 = start, N = finished)
 * @param {number} totalWaypoints
 */
export function progressFromWaypointIndex(waypointIndex, totalWaypoints) {
    if (totalWaypoints <= 0) return 0;
    return Math.max(0, Math.min(1, waypointIndex / totalWaypoints));
}
