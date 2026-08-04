/**
 * @fileoverview Playback animation hook — contract v1.0.2
 *
 * Phases: idle | running | paused | finished | scrubbing
 *
 * API:
 * - startPlayback(list, startPose)
 * - finishPlayback() — stop animation, KEEP playPose
 * - resetPlayback() / stopPlayback() — abort and return to initialPose
 * - pauseResume()
 * - seekToWaypoint(index) — index 0 = start, 1..N = after waypoint N-1
 * - stepNext() / stepPrev() — move by one complete waypoint
 * - setAutoPauseAtWaypoints(boolean)
 *
 * Observable: playbackPhase, playPose/displayPose, currentActionIndex,
 * currentWaypointIndex, totalActions, totalWaypoints, progress
 */

import { useState, useRef, useCallback, useEffect, useMemo } from "react";
import { DEG2RAD } from "./constants";
import { getPoseAfterActions, buildReversePlayback, computePoseUpToSection } from "./geometry";
import {
    buildPlaybackTimeline,
    findTimelineIndexForAction,
    shouldPauseAfterAction,
    computePoseAtActionIndex,
} from "./playbackTimeline";

const emptyCursor = () => ({
    list: [],
    idx: 0,
    phase: "idle",
    remainingPx: 0,
    remainingAngle: 0,
    moveDirection: 1,
    startPose: null,
});

export function usePlayback({
    initialPose,
    sections,
    unitToPx,
    currentSection,
    playbackSpeed = 1,
    unit = "cm",
    autoPauseAtWaypoints = false,
}) {
    const [playbackPhase, setPlaybackPhase] = useState("idle");
    const [isPaused, setIsPaused] = useState(false);
    const [playPose, setPlayPose] = useState({ ...initialPose });
    const [currentActionIndex, setCurrentActionIndex] = useState(0);
    const [currentWaypointIndex, setCurrentWaypointIndex] = useState(0); // 0 = at start
    const [totalActions, setTotalActions] = useState(0);
    const [timeline, setTimeline] = useState([]);

    const animRef = useRef(0);
    const actionCursorRef = useRef(emptyCursor());
    const startPoseRef = useRef({ ...initialPose });

    // Anti-stale refs for rAF loop
    const isPausedRef = useRef(isPaused);
    const playbackSpeedRef = useRef(playbackSpeed);
    const unitToPxRef = useRef(unitToPx);
    const unitRef = useRef(unit);
    const autoPauseRef = useRef(autoPauseAtWaypoints);
    const timelineRef = useRef([]);
    const scrubbingRef = useRef(false);
    const initialPoseRef = useRef(initialPose);
    const tickRef = useRef(null);
    const phaseRef = useRef("idle");
    const waypointIndexRef = useRef(0);

    useEffect(() => { isPausedRef.current = isPaused; }, [isPaused]);
    useEffect(() => { playbackSpeedRef.current = playbackSpeed; }, [playbackSpeed]);
    useEffect(() => { unitToPxRef.current = unitToPx; }, [unitToPx]);
    useEffect(() => { unitRef.current = unit; }, [unit]);
    useEffect(() => { autoPauseRef.current = autoPauseAtWaypoints; }, [autoPauseAtWaypoints]);
    useEffect(() => { timelineRef.current = timeline; }, [timeline]);
    useEffect(() => { initialPoseRef.current = initialPose; }, [initialPose]);
    useEffect(() => { phaseRef.current = playbackPhase; }, [playbackPhase]);
    useEffect(() => { waypointIndexRef.current = currentWaypointIndex; }, [currentWaypointIndex]);

    const isRunning = playbackPhase === "running" || playbackPhase === "paused";
    const totalWaypoints = timeline.length;
    const progress = totalWaypoints > 0 ? currentWaypointIndex / totalWaypoints : 0;

    const syncProgressFromCursor = useCallback(() => {
        const ac = actionCursorRef.current;
        const idx = ac.idx;
        setCurrentActionIndex(idx);
        const tl = timelineRef.current;
        if (!tl.length) {
            setCurrentWaypointIndex(0);
            return;
        }
        if (idx >= ac.list.length) {
            setCurrentWaypointIndex(tl.length);
            return;
        }
        const wpIdx = findTimelineIndexForAction(tl, idx);
        setCurrentWaypointIndex(wpIdx >= 0 ? wpIdx : 0);
    }, []);

    const finishPlayback = useCallback(() => {
        cancelAnimationFrame(animRef.current);
        animRef.current = 0;
        scrubbingRef.current = false;
        setIsPaused(false);
        isPausedRef.current = false;
        setPlaybackPhase("finished");
        phaseRef.current = "finished";
        const ac = actionCursorRef.current;
        setCurrentActionIndex(ac.list.length);
        setCurrentWaypointIndex(timelineRef.current.length);
    }, []);

    const resetPlayback = useCallback(() => {
        cancelAnimationFrame(animRef.current);
        animRef.current = 0;
        scrubbingRef.current = false;
        setIsPaused(false);
        isPausedRef.current = false;
        actionCursorRef.current = emptyCursor();
        setTimeline([]);
        timelineRef.current = [];
        setTotalActions(0);
        setCurrentActionIndex(0);
        setCurrentWaypointIndex(0);
        waypointIndexRef.current = 0;
        setPlayPose({ ...initialPoseRef.current });
        startPoseRef.current = { ...initialPoseRef.current };
        setPlaybackPhase("idle");
        phaseRef.current = "idle";
    }, []);

    // Backward-compatible alias: Stop = explicit reset to start
    const stopPlayback = resetPlayback;

    const tick = useCallback(() => {
        if (scrubbingRef.current) return;

        if (isPausedRef.current) {
            animRef.current = requestAnimationFrame(() => tickRef.current?.());
            return;
        }

        const ac = actionCursorRef.current;
        if (ac.idx >= ac.list.length) {
            finishPlayback();
            return;
        }

        const a = ac.list[ac.idx];
        const speed = playbackSpeedRef.current;
        const u2p = unitToPxRef.current;
        const rotStep = 5 * DEG2RAD * speed;
        const baseSpeed = unitRef.current === "mm" ? 400 : 40;
        const speedPx = (u2p(baseSpeed) / 60) * speed;

        let actionJustCompleted = false;
        let completedIdx = -1;

        setPlayPose((prev) => {
            let pose = { ...prev };
            if (a.type === "rotate") {
                if (ac.phase !== "rotate") {
                    ac.phase = "rotate";
                    ac.remainingAngle = a.angle * DEG2RAD;
                }
                const remaining = ac.remainingAngle;
                if (Math.abs(remaining) < 1e-3) {
                    ac.phase = "idle";
                    completedIdx = ac.idx;
                    ac.idx++;
                    actionJustCompleted = true;
                    return pose;
                }
                const step = Math.sign(remaining) * Math.min(Math.abs(remaining), rotStep);
                pose.theta += step;
                ac.remainingAngle -= step;
                if (Math.abs(ac.remainingAngle) < 1e-3) {
                    ac.phase = "idle";
                    completedIdx = ac.idx;
                    ac.idx++;
                    actionJustCompleted = true;
                }
            } else {
                if (ac.phase !== "move") {
                    ac.phase = "move";
                    ac.remainingPx = u2p(Math.abs(a.distance));
                    ac.moveDirection = Math.sign(a.distance) || 1;
                }
                const remainingPx = ac.remainingPx ?? 0;
                if (remainingPx < 1e-3) {
                    ac.phase = "idle";
                    completedIdx = ac.idx;
                    ac.idx++;
                    actionJustCompleted = true;
                    return pose;
                }
                const step = Math.min(speedPx, remainingPx);
                const direction = ac.moveDirection ?? 1;
                pose.x += Math.cos(pose.theta) * step * direction;
                pose.y += Math.sin(pose.theta) * step * direction;
                ac.remainingPx = remainingPx - step;
                if ((ac.remainingPx ?? 0) < 1e-3) {
                    ac.phase = "idle";
                    completedIdx = ac.idx;
                    ac.idx++;
                    actionJustCompleted = true;
                }
            }
            return pose;
        });

        if (actionJustCompleted && completedIdx >= 0) {
            setCurrentActionIndex(ac.idx);
            const tl = timelineRef.current;
            const wpIdx = findTimelineIndexForAction(tl, Math.min(ac.idx, Math.max(0, ac.list.length - 1)));
            if (ac.idx >= ac.list.length) {
                setCurrentWaypointIndex(tl.length);
            } else if (wpIdx >= 0) {
                setCurrentWaypointIndex(wpIdx);
            }

            if (shouldPauseAfterAction(tl, completedIdx, autoPauseRef.current)) {
                setIsPaused(true);
                isPausedRef.current = true;
                setPlaybackPhase("paused");
                phaseRef.current = "paused";
            }
        }

        if (ac.idx >= ac.list.length) {
            finishPlayback();
            return;
        }

        animRef.current = requestAnimationFrame(() => tickRef.current?.());
    }, [finishPlayback]);

    useEffect(() => {
        tickRef.current = tick;
    }, [tick]);

    const setupActions = useCallback((list, startPose, { run = false } = {}) => {
        cancelAnimationFrame(animRef.current);
        scrubbingRef.current = false;
        const actions = list || [];
        const pose = { ...(startPose || initialPoseRef.current) };
        startPoseRef.current = pose;
        setPlayPose(pose);

        const tl = buildPlaybackTimeline(actions, pose, unitToPxRef.current);
        setTimeline(tl);
        timelineRef.current = tl;
        setTotalActions(actions.length);
        setCurrentActionIndex(0);
        setCurrentWaypointIndex(0);
        waypointIndexRef.current = 0;

        actionCursorRef.current = {
            list: actions,
            idx: 0,
            phase: "idle",
            remainingPx: 0,
            remainingAngle: 0,
            moveDirection: 1,
            startPose: pose,
        };

        if (run) {
            setIsPaused(false);
            isPausedRef.current = false;
            setPlaybackPhase("running");
            phaseRef.current = "running";
            animRef.current = requestAnimationFrame(() => tickRef.current?.());
        } else {
            setIsPaused(true);
            isPausedRef.current = true;
            setPlaybackPhase(actions.length ? "paused" : "idle");
            phaseRef.current = actions.length ? "paused" : "idle";
        }
    }, []);

    const startPlayback = useCallback((list, startPose) => {
        setupActions(list, startPose, { run: true });
    }, [setupActions]);

    /** Load actions paused at start (for scrubber / step without auto-play). */
    const loadPlayback = useCallback((list, startPose) => {
        setupActions(list, startPose, { run: false });
    }, [setupActions]);

    /**
     * Seek to waypoint boundary.
     * @param {number} waypointIndex - 0 = start pose, 1..N = after waypoint (index-1)
     * @param {{resume?: boolean, actions?: Array, startPose?: object}} [opts]
     */
    const seekToWaypoint = useCallback((waypointIndex, opts = {}) => {
        // Optionally (re)load actions before seeking
        if (opts.actions) {
            setupActions(opts.actions, opts.startPose || initialPoseRef.current, { run: false });
        }

        const ac = actionCursorRef.current;
        const actions = ac.list;
        const tl = timelineRef.current;
        if (!actions.length || !tl.length) return;

        const clamped = Math.max(0, Math.min(waypointIndex, tl.length));
        scrubbingRef.current = true;
        cancelAnimationFrame(animRef.current);

        const startPose = startPoseRef.current || initialPoseRef.current;
        let pose;
        let actionIdx;

        if (clamped === 0) {
            pose = { ...startPose };
            actionIdx = 0;
        } else {
            const entry = tl[clamped - 1];
            pose = { ...entry.poseAfter };
            actionIdx = entry.actionEnd + 1;
        }

        ac.idx = actionIdx;
        ac.phase = "idle";
        ac.remainingPx = 0;
        ac.remainingAngle = 0;
        setPlayPose(pose);
        setCurrentActionIndex(actionIdx);
        setCurrentWaypointIndex(clamped);
        waypointIndexRef.current = clamped;

        const finished = actionIdx >= actions.length;
        if (finished) {
            scrubbingRef.current = false;
            setIsPaused(false);
            isPausedRef.current = false;
            setPlaybackPhase("finished");
            phaseRef.current = "finished";
            return;
        }

        if (opts.resume) {
            scrubbingRef.current = false;
            setIsPaused(false);
            isPausedRef.current = false;
            setPlaybackPhase("running");
            phaseRef.current = "running";
            animRef.current = requestAnimationFrame(() => tickRef.current?.());
        } else {
            scrubbingRef.current = false;
            setIsPaused(true);
            isPausedRef.current = true;
            setPlaybackPhase("paused");
            phaseRef.current = "paused";
        }
    }, [setupActions]);

    const stepNext = useCallback(() => {
        const tl = timelineRef.current;
        if (!tl.length) return;
        const next = Math.min(waypointIndexRef.current + 1, tl.length);
        seekToWaypoint(next);
    }, [seekToWaypoint]);

    const stepPrev = useCallback(() => {
        const tl = timelineRef.current;
        if (!tl.length) return;
        const prev = Math.max(waypointIndexRef.current - 1, 0);
        seekToWaypoint(prev);
    }, [seekToWaypoint]);

    const startMission = useCallback(() => {
        const fullActions = [];
        let currentPose = { ...initialPose };
        sections.forEach((s) => {
            if (!s.isVisible) return;
            const sectionStartPose = currentPose;
            s.actions.forEach((a) => {
                fullActions.push({ ...a, startPose: sectionStartPose });
            });
            currentPose = getPoseAfterActions(currentPose, s.actions, unitToPx);
        });
        startPlayback(fullActions, initialPose);
    }, [sections, initialPose, unitToPx, startPlayback]);

    const startMissionReverse = useCallback(() => {
        const fullActions = [];
        let currentPose = { ...initialPose };
        sections.forEach((s) => {
            if (!s.isVisible) return;
            const sectionStartPose = currentPose;
            s.actions.forEach((a) => {
                fullActions.push({ ...a, startPose: sectionStartPose });
            });
            currentPose = getPoseAfterActions(currentPose, s.actions, unitToPx);
        });
        const reverseList = buildReversePlayback(fullActions);
        startPlayback(reverseList, currentPose);
    }, [sections, initialPose, unitToPx, startPlayback]);

    const startSection = useCallback(() => {
        if (!currentSection) return;
        const startPose = computePoseUpToSection(sections, initialPose, currentSection.id, unitToPx);
        startPlayback(currentSection.actions, startPose);
    }, [currentSection, sections, initialPose, unitToPx, startPlayback]);

    const startSectionReverse = useCallback(() => {
        if (!currentSection) return;
        const startPose = computePoseUpToSection(sections, initialPose, currentSection.id, unitToPx);
        const endPose = getPoseAfterActions(startPose, currentSection.actions, unitToPx);
        const reverseList = buildReversePlayback(currentSection.actions);
        startPlayback(reverseList, endPose);
    }, [currentSection, sections, initialPose, unitToPx, startPlayback]);

    const pauseResume = useCallback(() => {
        if (phaseRef.current === "finished" || phaseRef.current === "idle") return;

        setIsPaused((prev) => {
            const next = !prev;
            isPausedRef.current = next;
            if (!next) {
                scrubbingRef.current = false;
                setPlaybackPhase("running");
                phaseRef.current = "running";
                cancelAnimationFrame(animRef.current);
                animRef.current = requestAnimationFrame(() => tickRef.current?.());
            } else {
                setPlaybackPhase("paused");
                phaseRef.current = "paused";
            }
            return next;
        });
    }, []);

    // Cleanup on unmount
    useEffect(() => {
        return () => cancelAnimationFrame(animRef.current);
    }, []);

    const canStepPrev = currentWaypointIndex > 0 && totalWaypoints > 0;
    const canStepNext = currentWaypointIndex < totalWaypoints && totalWaypoints > 0;
    const canReturnToStart =
        playbackPhase === "finished" ||
        playbackPhase === "paused" ||
        playbackPhase === "scrubbing" ||
        playbackPhase === "running" ||
        currentWaypointIndex > 0;

    const displayPose = useMemo(() => {
        if (playbackPhase === "idle") return initialPose;
        return playPose;
    }, [playbackPhase, playPose, initialPose]);

    return {
        // Phase / flags
        playbackPhase,
        isRunning,
        isPaused,
        // Poses
        playPose,
        displayPose,
        // Progress
        currentActionIndex,
        currentWaypointIndex,
        totalActions,
        totalWaypoints,
        progress,
        timeline,
        canStepPrev,
        canStepNext,
        canReturnToStart,
        // Controls
        startPlayback,
        loadPlayback,
        startMission,
        startMissionReverse,
        startSection,
        startSectionReverse,
        pauseResume,
        finishPlayback,
        resetPlayback,
        stopPlayback, // alias of resetPlayback
        seekToWaypoint,
        stepNext,
        stepPrev,
        actionCursorRef,
        // Internal helpers exposed for tests / advanced use
        computePoseAtActionIndex,
        syncProgressFromCursor,
    };
}
