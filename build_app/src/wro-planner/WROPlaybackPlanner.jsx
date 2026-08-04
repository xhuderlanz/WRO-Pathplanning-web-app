/**
 * @fileoverview WROPlaybackPlanner - Main Application Component
 * 
 * ARCHITECTURE: Stateless / Rubber-Band
 * 
 * This component uses a single source of truth (sections) and derives
 * all route data using useMemo. When any section is added, deleted, or
 * modified, the entire route is recalculated from scratch, ensuring:
 * 
 * 1. No stale data in playback (via ref-based access)
 * 2. Deleting middle sections naturally "reconnects" the path
 * 3. Predictable, testable behavior
 * 
 * STALE CLOSURE FIX:
 * - routeDataRef always holds the latest routeData
 * - handleStartMission* functions read from this ref
 * - useEffect auto-stops playback when route changes
 * 
 * @module WROPlaybackPlanner
 */

import React, { useState, useRef, useCallback, useEffect, useMemo } from "react";
import TopBar from "./TopBar";
import SectionsPanel from "./SectionsPanel";
import OptionsPanel from "./OptionsPanel";
import CanvasBoard from "./CanvasBoard";
import WaypointsPanel from "./WaypointsPanel";
import RobotSizeModal from "./components/RobotSizeModal";
import ShortcutsModal from "./ShortcutsModal";
import { usePlayback } from "./domain/playback";
import {
    FIELD_PRESETS,
    DEFAULT_FIELD_KEY,
    DEFAULT_GRID,
    DEFAULT_ROBOT,
    ZOOM_LIMITS,
    uid,
    MAT_MM,
    DEG2RAD,
    RAD2DEG,
    mmToPxPoint,
    pxToMmPoint,
    mmToPxSections,
    pxToMmSections
} from "./domain/constants";
import {
    normalizeAngle,
    getReferencePoint,
    computePoseUpToSection,
    getLastPoseOfSection,
    buildReversePlayback,
    buildActionsFromPolyline,
    pointsFromActions,
    projectPointWithReference,
    getPoseAfterActions
} from "./domain/geometry";
import {
    recalcAfterEditStable as recalcAllFollowingSections,
    recalcSectionFromPointsStable as recalcSectionFromPoints,
    recalcSectionsFromPointsStable
} from "./domain/sections_stable";
import {
    loadRobotConfig,
    saveRobotConfig
} from "./domain/robotConfigStorage";
import {
    calculateRouteInstructions,
    generatePlaybackActions as generatePlaybackActionsFromCalc,
    flattenSectionsToWaypoints
} from "./domain/pathCalculator";
import {
    normalizeSectionLabels,
    formatLabelWithAlias,
    formatWaypointScrubberLabel
} from "./domain/waypointLabels";
import {
    loadAppPreferences,
    saveAppPreferences
} from "./domain/appPreferencesStorage";
import { useMissionHistory } from "./hooks/useMissionHistory";

// Panel de Instrucciones: oculto en UI por ahora (código conservado para reactivar).
const SHOW_INSTRUCTIONS_PANEL = false;

function isEditableKeyboardTarget(target) {
    if (!target || !(target instanceof Element)) return false;
    const tag = target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (target.isContentEditable) return true;
    return Boolean(target.closest?.('input, textarea, select, [contenteditable="true"]'));
}

export default function WROPlaybackPlanner() {
    // =========================================================================
    // STATE - Field & Display Settings
    // =========================================================================
    const [fieldKey, setFieldKey] = useState(DEFAULT_FIELD_KEY);
    const [bgImage, setBgImage] = useState(null);
    const [bgOpacity, setBgOpacity] = useState(1);
    const [grid, setGrid] = useState({ ...DEFAULT_GRID });

    const [savedRobotConfig] = useState(() => loadRobotConfig());

    // Initialize robot state with saved config if available
    const [robot, setRobot] = useState(() => {
        if (savedRobotConfig) {
            return {
                ...DEFAULT_ROBOT,
                length: savedRobotConfig.length,
                width: savedRobotConfig.width,
                wheelOffset: savedRobotConfig.wheelOffset ?? DEFAULT_ROBOT.wheelOffset,
                color: savedRobotConfig.color ?? DEFAULT_ROBOT.color
            };
        }
        return { ...DEFAULT_ROBOT };
    });

    const [showRobotModal, setShowRobotModal] = useState(true);
    const [robotImgObj, setRobotImgObj] = useState(null);

    // =========================================================================
    // STATE - Sections + initialPose (PRIMARY DATA SOURCE via undo/redo history)
    // Snapshot unit: { sections, initialPose }. Coordinates in MM (tapete).
    // =========================================================================
    const [missionSeed] = useState(() => {
        const sectionId = uid('sec');
        return {
            sectionId,
            sections: [{
                id: sectionId,
                name: 'Sección 1',
                points: [],
                actions: [],
                color: DEFAULT_ROBOT.color,
                isVisible: true
            }],
            initialPose: {
                x: 354,
                y: 354,
                theta: savedRobotConfig?.initialTheta ?? 0
            }
        };
    });

    const {
        sections,
        initialPose,
        setSections,
        setInitialPose,
        applyUpdate,
        beginTransaction,
        commitTransaction,
        cancelTransaction,
        undo: undoHistory,
        redo: redoHistory,
        canUndo,
        canRedo,
        replaceMissionState,
        getSnapshot,
    } = useMissionHistory({
        sections: missionSeed.sections,
        initialPose: missionSeed.initialPose,
    });

    const [selectedSectionId, setSelectedSectionId] = useState(missionSeed.sectionId);
    const [expandedSections, setExpandedSections] = useState([missionSeed.sectionId]);

    // =========================================================================
    // STATE - Drawing & Interaction
    // =========================================================================
    const [drawMode, setDrawMode] = useState(true);
    const snapGrid = true;
    const [snap45, setSnap45] = useState(false);
    const [ghost, setGhost] = useState({
        x: 0, y: 0, theta: 0,
        reference: 'center',
        displayX: 0, displayY: 0,
        originX: 0, originY: 0,
        active: false,
    });
    const [dragging, setDragging] = useState({ active: false, sectionId: null, index: -1 });
    const [hoverNode, setHoverNode] = useState({ sectionId: null, index: -1 });
    const [draggingStart, setDraggingStart] = useState(false);
    const [showOptions, setShowOptions] = useState(false);
    const [isSectionsPanelCollapsed, setIsSectionsPanelCollapsed] = useState(false);
    const [isWaypointsPanelCollapsed, setIsWaypointsPanelCollapsed] = useState(false);
    const [rulerActive, setRulerActive] = useState(false);
    const [rulerPoints, setRulerPoints] = useState({ start: null, end: null });
    const [isSettingOrigin, setIsSettingOrigin] = useState(false);
    const [unit, setUnit] = useState('cm');
    const [reverseDrawing, setReverseDrawing] = useState(false);
    const [referenceMode, setReferenceMode] = useState('center');
    const [zoom, setZoom] = useState(1);
    const [pan, setPan] = useState({ x: 0, y: 0 });
    const [canvasBaseSize, setCanvasBaseSize] = useState({ width: 0, height: 0 });
    const [cursorGuide, setCursorGuide] = useState({ x: 0, y: 0, visible: false });
    const [cursorGuideColor, setCursorGuideColor] = useState('#ff0000ff');
    const [cursorGuideLineWidth, setCursorGuideLineWidth] = useState(4);
    const [playbackSpeed, setPlaybackSpeed] = useState(3);
    const [autoPauseAtWaypoints, setAutoPauseAtWaypoints] = useState(false);
    const [ghostRobotOpacity, setGhostRobotOpacity] = useState(0.4);
    const [ghostOpacityOverride, setGhostOpacityOverride] = useState(false);
    const [robotImageRotation, setRobotImageRotation] = useState(0);

    // Selected node for editing (clicked waypoint in canvas)
    // Format: { sectionId: string, index: number } or null
    const [selectedNode, setSelectedNode] = useState(null);

    // Keyboard shortcuts help modal
    const [showShortcuts, setShowShortcuts] = useState(false);

    // =========================================================================
    // OBSTACLE STATE
    // =========================================================================
    const [obstacles, setObstacles] = useState([]);
    const [selectedObstacleId, setSelectedObstacleId] = useState(null);
    const [collisionPadding, setCollisionPadding] = useState(1.5); // Default 5cm padding
    const [preventCollisions, setPreventCollisions] = useState(true);

    // =========================================================================
    // MISSION MARKERS STATE
    // Missions are visual markers indicating target locations (no collision)
    // =========================================================================
    const [missions, setMissions] = useState([]);
    const [selectedMissionId, setSelectedMissionId] = useState(null);

    // =========================================================================
    // APP PREFERENCES STATE (v1.0.4)
    // =========================================================================
    const [fontScale, setFontScale] = useState(() => {
        const prefs = loadAppPreferences();
        return prefs.fontScale;
    });

    // =========================================================================
    // REFS
    // =========================================================================
    const drawSessionRef = useRef({ active: false, lastPoint: null, addedDuringDrag: false });
    const drawThrottleRef = useRef({ lastAutoAddTs: 0 });
    const rightEraseTimerRef = useRef(null);
    const rightPressActiveRef = useRef(false);
    const containerRef = useRef(null);

    // REF-BASED ACCESS FOR STALE CLOSURE FIX
    // This ref ALWAYS holds the latest routeData, preventing stale closures
    const routeDataRef = useRef({
        waypoints: [],
        instructions: [],
        pathSegments: [],
        playbackActions: []
    });

    // =========================================================================
    // DERIVED STATE - Current Section
    // =========================================================================
    const currentSection = useMemo(
        () => sections.find(s => s.id === selectedSectionId),
        [sections, selectedSectionId]
    );

    // =========================================================================
    // UNIT CONVERSION HELPERS
    // =========================================================================
    const unitToPx = useCallback((val) => {
        const ppm = (canvasBaseSize.width) / (MAT_MM.w);
        const ppu = unit === 'mm' ? ppm : ppm * 10;
        return val * ppu;
    }, [canvasBaseSize, unit]);

    const pxToUnit = useCallback((px) => {
        const ppm = (canvasBaseSize.width) / (MAT_MM.w);
        const ppu = unit === 'mm' ? ppm : ppm * 10;
        if (!ppu) return 0;
        return px / ppu;
    }, [canvasBaseSize, unit]);

    // Calculate pixelsPerUnit for pathCalculator
    const pixelsPerUnit = useMemo(() => {
        const ppm = (canvasBaseSize.width) / (MAT_MM.w);
        return unit === 'mm' ? ppm : ppm * 10;
    }, [canvasBaseSize, unit]);

    // Convert sections (points in mm) and initialPose (mm) to pixel coords for current canvas size.
    // This way the path keeps correct scale when panels collapse/expand and canvas resizes.
    const { sectionsPx, initialPosePx } = useMemo(() => {
        const cw = canvasBaseSize.width || 1;
        const ch = canvasBaseSize.height || 1;
        const sectionsPx = sections.map(s => ({
            ...s,
            points: s.points.map(p => {
                const px = mmToPxPoint(p.x, p.y, cw, ch);
                return { ...p, x: px.x, y: px.y };
            })
        }));
        const px = mmToPxPoint(initialPose.x, initialPose.y, cw, ch);
        const initialPosePx = { ...initialPose, x: px.x, y: px.y };
        return { sectionsPx, initialPosePx };
    }, [sections, initialPose, canvasBaseSize.width, canvasBaseSize.height]);

    // Obstacles and missions in mm → px for current canvas (scale with layout like sections)
    const obstaclesPx = useMemo(() => {
        const cw = canvasBaseSize.width || 1;
        const ch = canvasBaseSize.height || 1;
        return obstacles.map(obs => {
            const pos = mmToPxPoint(obs.x, obs.y, cw, ch);
            return {
                ...obs,
                x: pos.x,
                y: pos.y,
                w: obs.w * cw / MAT_MM.w,
                h: obs.h * ch / MAT_MM.h
            };
        });
    }, [obstacles, canvasBaseSize.width, canvasBaseSize.height]);

    const missionsPx = useMemo(() => {
        const cw = canvasBaseSize.width || 1;
        const ch = canvasBaseSize.height || 1;
        return missions.map(m => {
            const pos = mmToPxPoint(m.x, m.y, cw, ch);
            return {
                ...m,
                x: pos.x,
                y: pos.y,
                size: m.size * cw / MAT_MM.w
            };
        });
    }, [missions, canvasBaseSize.width, canvasBaseSize.height]);

    // =========================================================================
    // STATELESS ROUTE CALCULATION
    // 
    // This useMemo block is the core of the "rubber-band" architecture.
    // It recalculates EVERYTHING whenever sections change.
    // =========================================================================
    const routeData = useMemo(() => {
        // Flatten sections (in px for current canvas) to waypoints array
        const waypoints = flattenSectionsToWaypoints(
            sectionsPx.filter(s => s.isVisible)
        );

        // Skip if no waypoints or invalid pixelsPerUnit
        if (waypoints.length === 0 || !pixelsPerUnit || pixelsPerUnit <= 0) {
            return {
                waypoints: [],
                instructions: [],
                pathSegments: [],
                playbackActions: []
            };
        }

        // Calculate route using stateless pathCalculator (expects pixel coords)
        const { instructions, pathSegments, poses } = calculateRouteInstructions(
            initialPosePx,
            waypoints,
            pixelsPerUnit
        );

        // Generate playback actions
        const playbackActions = generatePlaybackActionsFromCalc(
            initialPosePx,
            waypoints,
            pixelsPerUnit
        );

        return {
            waypoints,
            instructions,
            pathSegments,
            playbackActions,
            poses
        };
    }, [sectionsPx, initialPosePx, pixelsPerUnit]);

    // =========================================================================
    // SYNC REF WITH LATEST ROUTE DATA (STALE CLOSURE FIX)
    // This ensures routeDataRef always has the latest data
    // =========================================================================
    useEffect(() => {
        routeDataRef.current = routeData;
    }, [routeData]);

    // =========================================================================
    // APPLY FONT SCALE TO HTML ROOT (v1.0.4)
    // =========================================================================
    useEffect(() => {
        document.documentElement.style.setProperty('--app-font-scale', String(fontScale));
    }, [fontScale]);

    // Handler for font scale change
    const handleFontScaleChange = useCallback((newScale) => {
        setFontScale(newScale);
        saveAppPreferences({ fontScale: newScale });
    }, []);

    // =========================================================================
    // PLAYBACK HOOK (for animation primitives)
    // We use startPlayback directly with fresh actions from routeDataRef
    // =========================================================================
    const {
        isRunning,
        isPaused,
        playPose,
        displayPose,
        playbackPhase,
        startPlayback,
        loadPlayback,
        pauseResume,
        stopPlayback,
        resetPlayback,
        seekToWaypoint,
        stepNext,
        stepPrev,
        currentWaypointIndex,
        totalWaypoints,
        canStepPrev,
        canStepNext,
        canReturnToStart,
        actionCursorRef
    } = usePlayback({
        initialPose: initialPosePx,
        sections: sectionsPx,
        unitToPx,
        currentSection,
        playbackSpeed,
        unit,
        autoPauseAtWaypoints,
    });

    const showPlaybackOverlay =
        playbackPhase === "running" ||
        playbackPhase === "paused" ||
        playbackPhase === "finished" ||
        playbackPhase === "scrubbing";

    // Scrubber label: Inicio / S1-A / S1-B · alias (v1.0.4)
    const currentWaypointLabel = useMemo(
        () => formatWaypointScrubberLabel(sections, currentWaypointIndex),
        [sections, currentWaypointIndex]
    );

    const ensurePlaybackLoaded = useCallback((actions, startPose) => {
        if (!actions?.length) return false;
        loadPlayback(actions, startPose);
        return true;
    }, [loadPlayback]);

    const handleStepNext = useCallback(() => {
        const latest = routeDataRef.current;
        if (playbackPhase === "idle" || totalWaypoints === 0) {
            if (!ensurePlaybackLoaded(latest.playbackActions, initialPosePx)) return;
        }
        stepNext();
    }, [playbackPhase, totalWaypoints, ensurePlaybackLoaded, stepNext, initialPosePx]);

    const handleStepPrev = useCallback(() => {
        const latest = routeDataRef.current;
        if (playbackPhase === "idle" || totalWaypoints === 0) {
            if (!ensurePlaybackLoaded(latest.playbackActions, initialPosePx)) return;
            return;
        }
        stepPrev();
    }, [playbackPhase, totalWaypoints, ensurePlaybackLoaded, stepPrev, initialPosePx]);

    const handleSeekToWaypoint = useCallback((wpIndex) => {
        const latest = routeDataRef.current;
        const actions = latest.playbackActions;
        if (!actions?.length) return;
        if (playbackPhase === "idle" || totalWaypoints === 0) {
            seekToWaypoint(wpIndex, { actions, startPose: initialPosePx });
            return;
        }
        seekToWaypoint(wpIndex);
    }, [playbackPhase, totalWaypoints, seekToWaypoint, initialPosePx]);

    const handleReturnToStart = useCallback(() => {
        resetPlayback();
    }, [resetPlayback]);

    const handleTogglePauseOnSelectedWaypoint = useCallback(() => {
        if (!selectedNode || selectedNode.sectionId == null || selectedNode.index < 0) return;
        setSections((secs) =>
            secs.map((s) => {
                if (s.id !== selectedNode.sectionId) return s;
                return {
                    ...s,
                    points: s.points.map((p, i) =>
                        i === selectedNode.index
                            ? { ...p, pauseOnArrival: !p.pauseOnArrival }
                            : p
                    ),
                };
            })
        );
    }, [selectedNode]);

    const selectedWaypointPauseOnArrival = (() => {
        if (!selectedNode) return false;
        const sec = sections.find((s) => s.id === selectedNode.sectionId);
        const pt = sec?.points?.[selectedNode.index];
        return Boolean(pt?.pauseOnArrival);
    })();

    // =========================================================================
    // AUTO-STOP PLAYBACK WHEN ROUTE CHANGES (STALE DATA PREVENTION)
    // 
    // When the path is modified (add/delete/edit), immediately stop any
    // running playback to prevent the robot from following a "ghost path".
    // =========================================================================
    const previousRouteVersionRef = useRef(0);
    const routeVersion = useMemo(() => {
        // Generate a simple version hash based on waypoints count and last waypoint
        const wps = routeData.waypoints;
        if (wps.length === 0) return 0;
        const last = wps[wps.length - 1];
        return wps.length * 10000
            + Math.floor((last?.x || 0) + (last?.y || 0))
            + Math.round(initialPose.theta * 1000);
    }, [routeData.waypoints, initialPose.theta]);

    useEffect(() => {
        // Skip on initial mount
        if (previousRouteVersionRef.current === 0) {
            previousRouteVersionRef.current = routeVersion;
            return;
        }

        // If route changed during any active playback phase, abort and reset
        if (
            previousRouteVersionRef.current !== routeVersion &&
            (isRunning || playbackPhase === "finished" || playbackPhase === "paused" || playbackPhase === "scrubbing")
        ) {
            console.log('[WROPlaybackPlanner] Route changed during playback - auto-stopping');
            resetPlayback();
        }

        previousRouteVersionRef.current = routeVersion;
    }, [routeVersion, isRunning, playbackPhase, resetPlayback]);

    // =========================================================================
    // CUSTOM MISSION HANDLERS (USE REF-BASED ACCESS - NO STALE CLOSURES)
    // 
    // These use startPlayback directly with fresh actions from routeDataRef.
    // This guarantees we ALWAYS use the latest calculated playback data.
    // =========================================================================

    /**
     * Start full mission playback using the LATEST playback actions.
     * Reads from routeDataRef to avoid stale closure issues.
     */
    const handleStartMission = useCallback(() => {
        // Always stop any running playback first
        stopPlayback();

        // Read fresh data from ref (NOT from closure)
        const latestRouteData = routeDataRef.current;
        const actions = latestRouteData.playbackActions;

        if (!actions || actions.length === 0) {
            console.warn('[WROPlaybackPlanner] Cannot start mission: no playback actions');
            return;
        }

        console.log('[WROPlaybackPlanner] Starting mission with', actions.length, 'actions');

        // Use startPlayback directly with fresh actions
        startPlayback(actions, initialPosePx);
    }, [stopPlayback, startPlayback, initialPosePx]);

    /**
     * Start reverse mission playback.
     * Reverses the fresh playbackActions from routeDataRef.
     */
    const handleStartMissionReverse = useCallback(() => {
        stopPlayback();

        const latestRouteData = routeDataRef.current;
        const actions = latestRouteData.playbackActions;

        if (!actions || actions.length === 0) {
            console.warn('[WROPlaybackPlanner] Cannot start reverse mission: no playback actions');
            return;
        }

        // Reverse the actions: negate angles and distances, reverse order
        const reversedActions = [];
        for (let i = actions.length - 1; i >= 0; i--) {
            const action = actions[i];
            if (action.type === 'rotate') {
                reversedActions.push({ ...action, angle: -action.angle });
            } else if (action.type === 'move') {
                reversedActions.push({ ...action, distance: -action.distance });
            }
        }

        // Calculate end pose to start reverse from there
        const waypoints = latestRouteData.waypoints;
        const lastPose = waypoints.length > 0
            ? latestRouteData.poses?.[latestRouteData.poses.length - 1] || initialPosePx
            : initialPosePx;

        console.log('[WROPlaybackPlanner] Starting reverse mission with', reversedActions.length, 'actions');
        startPlayback(reversedActions, lastPose);
    }, [stopPlayback, startPlayback, initialPosePx]);

    /**
     * Start current section playback.
     * Uses fresh data to find the section's actions.
     */
    const handleStartSection = useCallback(() => {
        stopPlayback();

        if (!currentSection) {
            console.warn('[WROPlaybackPlanner] No section selected');
            return;
        }

        const latestRouteData = routeDataRef.current;

        // Filter actions that belong to current section
        const sectionActions = latestRouteData.playbackActions.filter(
            a => a.sectionId === currentSection.id
        );

        if (sectionActions.length === 0) {
            console.warn('[WROPlaybackPlanner] No actions in current section');
            return;
        }

        // Calculate start pose for this section
        const startPose = computePoseUpToSection(sectionsPx, initialPosePx, currentSection.id, unitToPx);

        console.log('[WROPlaybackPlanner] Starting section with', sectionActions.length, 'actions');
        startPlayback(sectionActions, startPose);
    }, [stopPlayback, startPlayback, currentSection, sectionsPx, initialPosePx, unitToPx]);

    /**
     * Start current section reverse playback.
     */
    const handleStartSectionReverse = useCallback(() => {
        stopPlayback();

        if (!currentSection) {
            console.warn('[WROPlaybackPlanner] No section selected');
            return;
        }

        const latestRouteData = routeDataRef.current;

        // Filter actions that belong to current section
        const sectionActions = latestRouteData.playbackActions.filter(
            a => a.sectionId === currentSection.id
        );

        if (sectionActions.length === 0) {
            console.warn('[WROPlaybackPlanner] No actions in current section');
            return;
        }

        // Reverse the actions
        const reversedActions = [];
        for (let i = sectionActions.length - 1; i >= 0; i--) {
            const action = sectionActions[i];
            if (action.type === 'rotate') {
                reversedActions.push({ ...action, angle: -action.angle });
            } else if (action.type === 'move') {
                reversedActions.push({ ...action, distance: -action.distance });
            }
        }

        // Calculate end pose of section to start reverse from there
        const startPose = computePoseUpToSection(sectionsPx, initialPosePx, currentSection.id, unitToPx);
        const endPose = getPoseAfterActions(startPose, currentSection.actions, unitToPx);

        console.log('[WROPlaybackPlanner] Starting section reverse with', reversedActions.length, 'actions');
        startPlayback(reversedActions, endPose);
    }, [stopPlayback, startPlayback, currentSection, sectionsPx, initialPosePx, unitToPx]);

    // =========================================================================
    // EFFECTS
    // =========================================================================

    // Load field background
    useEffect(() => {
        const preset = FIELD_PRESETS.find(p => p.key === fieldKey);
        if (preset && preset.bg) {
            const img = new Image();
            img.src = preset.bg;
            img.onload = () => setBgImage(img);
        } else {
            setBgImage(null);
        }
    }, [fieldKey]);

    // Load robot image
    useEffect(() => {
        if (robot.imageSrc) {
            const img = new Image();
            img.src = robot.imageSrc;
            img.onload = () => setRobotImgObj(img);
        } else {
            setRobotImgObj(null);
        }
    }, [robot.imageSrc]);

    // Auto-expand selected section
    useEffect(() => {
        setExpandedSections([selectedSectionId]);
    }, [selectedSectionId]);

    // Container resize handling
    useEffect(() => {
        const updateSize = () => {
            const container = containerRef.current;
            if (container) {
                const rect = container.getBoundingClientRect();
                const aspect = MAT_MM.w / MAT_MM.h;
                const w = Math.max(200, Math.floor(rect.width));
                const h = Math.floor(w / aspect);
                setCanvasBaseSize({ width: w, height: h });
            }
        };

        const resizeObserver = new ResizeObserver(() => updateSize());
        if (containerRef.current) {
            resizeObserver.observe(containerRef.current);
        }
        updateSize();

        return () => resizeObserver.disconnect();
    }, []);

    // =========================================================================
    // HANDLERS - Section Management
    // =========================================================================

    /**
     * Delete a section and all its waypoints.
     * This is the "rubber-band" delete - it simply removes the section,
     * and the useMemo recalculates the route automatically.
     */
    const handleDeleteSection = useCallback((sectionId) => {
        // ✅ IMPORTANT: Stop playback BEFORE modifying sections
        // This prevents race conditions where playback reads stale data
        if (isRunning) {
            stopPlayback();
        }

        setSections(prevSections => {
            // Don't delete if it's the last section
            if (prevSections.length <= 1) {
                return prevSections;
            }

            const filtered = prevSections.filter(s => s.id !== sectionId);

            // Update selected section if needed
            if (selectedSectionId === sectionId && filtered.length > 0) {
                setSelectedSectionId(filtered[0].id);
            }

            return filtered;
        });
    }, [selectedSectionId, isRunning, stopPlayback]);

    /**
     * Delete all waypoints from a section (without deleting the section itself).
     */
    const handleClearSection = useCallback((sectionId) => {
        if (isRunning) {
            stopPlayback();
        }

        setSections(prevSections =>
            prevSections.map(s =>
                s.id === sectionId
                    ? { ...s, points: [], actions: [] }
                    : s
            )
        );
    }, [isRunning, stopPlayback]);

    const updateSectionActions = useCallback((sectionId, newActions) => {
        // Stop playback when actions are modified
        if (isRunning) {
            stopPlayback();
        }

        const cw = canvasBaseSize.width || 1;
        const ch = canvasBaseSize.height || 1;

        setSections(prev => {
            const prevPx = mmToPxSections(prev, cw, ch);
            const modified = prevPx.map(s => {
                if (s.id !== sectionId) return s;
                const startPose = computePoseUpToSection(prevPx, initialPosePx, s.id, unitToPx);
                const newPoints = pointsFromActions(newActions, startPose, unitToPx);
                const endPose = getPoseAfterActions(startPose, newActions, unitToPx);
                return {
                    ...s,
                    points: newPoints,
                    actions: newActions,
                    startAngle: startPose.theta * RAD2DEG,
                    endAngle: endPose.theta * RAD2DEG
                };
            });

            const changedIndex = modified.findIndex(s => s.id === sectionId);
            if (changedIndex === -1 || changedIndex === modified.length - 1) {
                return pxToMmSections(modified, cw, ch);
            }

            let runningPose = getPoseAfterActions(
                computePoseUpToSection(modified, initialPosePx, sectionId, unitToPx),
                newActions,
                unitToPx
            );

            const result = [...modified];
            for (let i = changedIndex + 1; i < result.length; i++) {
                const section = result[i];
                const endPose = getPoseAfterActions(runningPose, section.actions, unitToPx);
                const updatedPoints = pointsFromActions(section.actions, runningPose, unitToPx);
                result[i] = {
                    ...section,
                    points: updatedPoints,
                    startAngle: runningPose.theta * RAD2DEG,
                    endAngle: endPose.theta * RAD2DEG
                };
                runningPose = endPose;
            }

            return pxToMmSections(result, cw, ch);
        });
    }, [initialPosePx, unitToPx, isRunning, stopPlayback, canvasBaseSize.width, canvasBaseSize.height]);

    const removeLastPointFromCurrentSection = useCallback(() => {
        if (!currentSection || currentSection.points.length === 0) return;

        if (isRunning) {
            stopPlayback();
        }

        const cw = canvasBaseSize.width || 1;
        const ch = canvasBaseSize.height || 1;

        setSections(prev => {
            const modified = prev.map(s => {
                if (s.id !== currentSection.id) return s;
                const newPts = s.points.slice(0, -1);
                return { ...s, points: newPts };
            });
            const modifiedPx = mmToPxSections(modified, cw, ch);
            const result = recalcSectionsFromPointsStable({ sections: modifiedPx, initialPose: initialPosePx, unitToPx, pxToUnit });
            return pxToMmSections(result, cw, ch);
        });
    }, [currentSection, initialPosePx, pxToUnit, unitToPx, isRunning, stopPlayback, canvasBaseSize.width, canvasBaseSize.height]);

    /** Convert sections (mm) to px, run recalc, return result in mm. Used by CanvasBoard when adding/dragging points. Optional initialPosePxOverride (e.g. when dragging start pose). */
    const recalcSectionsAndConvertToMm = useCallback((modifiedMm, initialPosePxOverride) => {
        const cw = canvasBaseSize.width || 1;
        const ch = canvasBaseSize.height || 1;
        const modifiedPx = mmToPxSections(modifiedMm, cw, ch);
        const pose = initialPosePxOverride ?? initialPosePx;
        const result = recalcSectionsFromPointsStable({ sections: modifiedPx, initialPose: pose, unitToPx, pxToUnit });
        return pxToMmSections(result, cw, ch);
    }, [canvasBaseSize.width, canvasBaseSize.height, initialPosePx, unitToPx, pxToUnit]);

    /**
     * Update the real initial pose and keep section actions synchronized.
     * Accepts the same value/updater signature as a React state setter.
     * Uses applyUpdate so pose + sections stay one atomic history snapshot.
     */
    const handleInitialPoseChange = useCallback((update) => {
        if (isRunning) stopPlayback();

        let nextTheta = null;
        applyUpdate((prev) => {
            const nextPose = typeof update === 'function' ? update(prev.initialPose) : update;
            if (!nextPose) return prev;
            nextTheta = nextPose.theta;

            const cw = canvasBaseSize.width || 1;
            const ch = canvasBaseSize.height || 1;
            const positionPx = mmToPxPoint(nextPose.x, nextPose.y, cw, ch);
            const nextPosePx = { ...nextPose, x: positionPx.x, y: positionPx.y };

            const nextSections = prev.sections.some(section => section.points?.length)
                ? recalcSectionsAndConvertToMm(prev.sections, nextPosePx)
                : prev.sections;

            return { sections: nextSections, initialPose: nextPose };
        });

        if (nextTheta != null) {
            saveRobotConfig({
                length: robot.length,
                width: robot.width,
                wheelOffset: robot.wheelOffset,
                color: robot.color,
                initialTheta: nextTheta
            });
        }
    }, [
        isRunning,
        stopPlayback,
        applyUpdate,
        canvasBaseSize.width,
        canvasBaseSize.height,
        recalcSectionsAndConvertToMm,
        robot.length,
        robot.width,
        robot.wheelOffset,
        robot.color
    ]);

    /** Update initialPose from canvas pixel coords (e.g. when user drags start pose). */
    const setInitialPoseFromPx = useCallback((posePx) => {
        const cw = canvasBaseSize.width || 1;
        const ch = canvasBaseSize.height || 1;
        const mm = pxToMmPoint(posePx.x, posePx.y, cw, ch);
        setInitialPose(prev => ({ ...prev, x: mm.x, y: mm.y }));
    }, [canvasBaseSize.width, canvasBaseSize.height, setInitialPose]);

    /** Undo/redo with playback reset so animated pose does not linger. */
    const handleUndo = useCallback(() => {
        if (!canUndo) return;
        resetPlayback();
        undoHistory();
    }, [canUndo, resetPlayback, undoHistory]);

    const handleRedo = useCallback(() => {
        if (!canRedo) return;
        resetPlayback();
        redoHistory();
    }, [canRedo, resetPlayback, redoHistory]);

    // Global undo/redo shortcuts (skip when typing in inputs)
    useEffect(() => {
        const onKeyDown = (e) => {
            if (!(e.ctrlKey || e.metaKey)) return;
            if (isEditableKeyboardTarget(e.target)) return;
            const key = e.key.toLowerCase();
            if (key === 'z' && !e.shiftKey) {
                e.preventDefault();
                handleUndo();
                return;
            }
            if (key === 'y' || (key === 'z' && e.shiftKey)) {
                e.preventDefault();
                handleRedo();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [handleUndo, handleRedo]);

    /** Convert canvas pixel coords to mm (for storing new/updated points). Pass to CanvasBoard. */
    const pxToMmPointForCanvas = useCallback((px, py) => {
        return pxToMmPoint(px, py, canvasBaseSize.width || 1, canvasBaseSize.height || 1);
    }, [canvasBaseSize.width, canvasBaseSize.height]);

    const addSection = () => {
        const newId = uid('sec');
        const randomColor = '#' + Math.floor(Math.random() * 16777215).toString(16).padStart(6, '0');
        setSections(prev => [...prev, {
            id: newId,
            name: `Sección ${prev.length + 1}`,
            points: [],
            actions: [],
            color: randomColor,
            isVisible: true
        }]);
        setSelectedSectionId(newId);
        setExpandedSections(prev => [...prev, newId]);
    };

    const toggleSectionExpansion = (id) => {
        setExpandedSections(prev => prev.includes(id) ? [] : [id]);
    };

    const toggleSectionVisibility = (id) => {
        if (isRunning) {
            stopPlayback();
        }
        setSections(prev => prev.map(s => s.id === id ? { ...s, isVisible: !s.isVisible } : s));
    };

    // =========================================================================
    // HANDLERS - Tools & Navigation
    // =========================================================================

    const handleRulerToggle = () => {
        setRulerActive(prev => !prev);
        setRulerPoints({ start: null, end: null });
    };

    const handleZoomIn = () => setZoom(z => Math.min(z + ZOOM_LIMITS.step, ZOOM_LIMITS.max));
    const handleZoomOut = () => setZoom(z => Math.max(z - ZOOM_LIMITS.step, ZOOM_LIMITS.min));
    const handleZoomReset = () => { setZoom(1); setPan({ x: 0, y: 0 }); };

    /**
     * Toggle reverse direction for either:
     * 1. The selected waypoint (if one is selected)
     * 2. The global reverseDrawing state (for new points)
     */
    const handleToggleReverse = useCallback(() => {
        if (selectedNode && selectedNode.sectionId && selectedNode.index >= 0) {
            // Toggle the reverse property of the selected waypoint
            if (isRunning) {
                stopPlayback();
            }

            const cw = canvasBaseSize.width || 1;
            const ch = canvasBaseSize.height || 1;

            setSections(prevSections => {
                const modified = prevSections.map(s => {
                    if (s.id !== selectedNode.sectionId) return s;

                    const newPoints = s.points.map((p, i) => {
                        if (i !== selectedNode.index) return p;
                        return { ...p, reverse: !p.reverse };
                    });

                    return { ...s, points: newPoints };
                });

                const modifiedPx = mmToPxSections(modified, cw, ch);
                const result = recalcSectionsFromPointsStable({
                    sections: modifiedPx,
                    initialPose: initialPosePx,
                    unitToPx,
                    pxToUnit
                });
                return pxToMmSections(result, cw, ch);
            });

            console.log('[WROPlaybackPlanner] Toggled reverse for waypoint:', selectedNode);
        } else {
            // No waypoint selected - toggle global reverseDrawing for new points
            setReverseDrawing(prev => !prev);
        }
    }, [selectedNode, isRunning, stopPlayback, initialPosePx, unitToPx, pxToUnit, canvasBaseSize.width, canvasBaseSize.height]);

    const handleBgUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (evt) => {
            const img = new Image();
            img.onload = () => {
                setBgImage(img);
                setFieldKey('custom');
            };
            img.src = evt.target.result;
        };
        reader.readAsDataURL(file);
    };

    const handleRobotImageUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (evt) => {
            setRobot(r => ({ ...r, imageSrc: evt.target.result }));
        };
        reader.readAsDataURL(file);
    };

    // =========================================================================
    // HANDLERS - Import/Export
    // =========================================================================

    const exportMission = () => {
        // Normalize sections before export (v1.0.4)
        const normalizedSections = normalizeSectionLabels(sections);
        
        const data = {
            version: 2,
            timestamp: Date.now(),
            coordSystem: 'mm',
            fieldKey,
            grid,
            robot,
            initialPose,
            sections: normalizedSections,
            unit
        };
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `wro_mission_${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const importMission = (e) => {
        const file = e.target.files[0];
        if (!file) return;

        // Stop playback before import
        if (isRunning) {
            stopPlayback();
        }
        resetPlayback();

        const reader = new FileReader();
        reader.onload = (evt) => {
            try {
                const data = JSON.parse(evt.target.result);
                if (data.fieldKey) setFieldKey(data.fieldKey);
                if (data.grid) setGrid(data.grid);
                if (data.robot) setRobot(data.robot);
                if (data.unit) setUnit(data.unit);
                const cw = canvasBaseSize.width || 800;
                const ch = canvasBaseSize.height || 387;

                const current = getSnapshot();
                let nextPose = current.initialPose;
                if (data.initialPose) {
                    if (data.coordSystem === 'mm') {
                        nextPose = data.initialPose;
                    } else {
                        const mm = pxToMmPoint(data.initialPose.x, data.initialPose.y, cw, ch);
                        nextPose = {
                            ...current.initialPose,
                            x: mm.x,
                            y: mm.y,
                            theta: data.initialPose.theta ?? current.initialPose.theta
                        };
                    }
                }

                let nextSections = current.sections;
                if (data.sections) {
                    let importedSections;
                    if (data.coordSystem === 'mm') {
                        importedSections = data.sections;
                    } else {
                        importedSections = pxToMmSections(data.sections, cw, ch);
                    }
                    // Normalize labels (v1.0.4): ensure all points have id, label, displayName
                    nextSections = normalizeSectionLabels(importedSections);
                }

                // Replace mission state and clear undo/redo (avoid incompatible snapshots)
                replaceMissionState({ sections: nextSections, initialPose: nextPose });
            } catch (err) {
                console.error("Error importando misión", err);
                alert("Archivo inválido");
            }
        };
        reader.readAsText(file);
    };

    const handleContextMenu = useCallback((e) => {
        e.preventDefault();
    }, []);

    const toggleUnit = () => {
        const nextUnit = unit === 'cm' ? 'mm' : 'cm';
        const factor = nextUnit === 'mm' ? 10 : 0.1;

        setRobot(r => ({
            ...r,
            width: r.width * factor,
            length: r.length * factor,
            wheelOffset: r.wheelOffset ? r.wheelOffset * factor : r.wheelOffset
        }));
        setGrid(g => ({ ...g, cellSize: g.cellSize * factor }));
        const nextSections = sections.map(s => ({
            ...s,
            actions: s.actions.map(a => a.type === 'move' ? { ...a, distance: a.distance * factor } : a)
        }));
        // Clear history: unit-scaled distances are incompatible with prior snapshots
        replaceMissionState({ sections: nextSections, initialPose });
        setUnit(nextUnit);
    };

    // =========================================================================
    // HANDLERS - Obstacles
    // =========================================================================

    const handleAddObstacle = useCallback(() => {
        const cw = canvasBaseSize.width || 800;
        const ch = canvasBaseSize.height || 387;
        const sizePx = unitToPx(20); // 20cm default size
        const pos = pxToMmPoint(cw / 2, ch / 2, cw, ch);
        const wMm = sizePx * MAT_MM.w / cw;
        const hMm = sizePx * MAT_MM.h / ch;
        const newObstacle = {
            id: uid('obs'),
            x: pos.x,
            y: pos.y,
            w: wMm,
            h: hMm,
            color: '#f97316', // orange-500
            rotation: 0
        };
        setObstacles(prev => [...prev, newObstacle]);
        setSelectedObstacleId(newObstacle.id);
    }, [canvasBaseSize, unitToPx]);

    const handleUpdateObstacle = useCallback((id, newProps) => {
        const cw = canvasBaseSize.width || 800;
        const ch = canvasBaseSize.height || 387;
        setObstacles(prev => prev.map(obs => {
            if (obs.id !== id) return obs;
            const updates = { ...newProps };
            if (newProps.x !== undefined && newProps.y !== undefined) {
                const pos = pxToMmPoint(newProps.x, newProps.y, cw, ch);
                updates.x = pos.x;
                updates.y = pos.y;
            }
            if (newProps.w !== undefined) updates.w = newProps.w * MAT_MM.w / cw;
            if (newProps.h !== undefined) updates.h = newProps.h * MAT_MM.h / ch;
            return { ...obs, ...updates };
        }));
    }, [canvasBaseSize.width, canvasBaseSize.height]);

    const handleDeleteObstacle = useCallback(() => {
        if (!selectedObstacleId) return;
        setObstacles(prev => prev.filter(obs => obs.id !== selectedObstacleId));
        setSelectedObstacleId(null);
    }, [selectedObstacleId]);

    const handleSelectObstacle = useCallback((id) => {
        setSelectedObstacleId(id);
        if (id) {
            setSelectedNode(null);
            if (setSelectedSectionId && sections.length > 0) {
                // Optional: Keep section selected or deselect? 
                // Usually nice to deselect section logic if editing obstacle
            }
        }
    }, [setSelectedNode]);

    const handleExportObstacles = useCallback(() => {
        const data = {
            version: "1.0",
            coordSystem: 'mm',
            obstacles
        };
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `obstaculos_campo.json`;
        a.click();
        URL.revokeObjectURL(url);
    }, [obstacles]);

    const handleImportObstacles = useCallback((e) => {
        const file = e.target.files[0];
        if (!file) return;

        if (isRunning) {
            stopPlayback();
        }

        const reader = new FileReader();
        reader.onload = (evt) => {
            try {
                const data = JSON.parse(evt.target.result);
                // Validation
                if (!data.obstacles || !Array.isArray(data.obstacles)) {
                    alert("Archivo inválido: No se encontró la lista de obstáculos.");
                    return;
                }

                if (data.coordSystem === 'mm') {
                    setObstacles(data.obstacles);
                } else {
                    const cw = 800;
                    const ch = Math.floor((800 * MAT_MM.h) / MAT_MM.w);
                    const obstaclesMm = data.obstacles.map(obs => {
                        const pos = pxToMmPoint(obs.x, obs.y, cw, ch);
                        return {
                            ...obs,
                            x: pos.x,
                            y: pos.y,
                            w: obs.w * MAT_MM.w / cw,
                            h: obs.h * MAT_MM.h / ch
                        };
                    });
                    setObstacles(obstaclesMm);
                }

                // Select nothing
                setSelectedObstacleId(null);
            } catch (err) {
                console.error("Error importando obstáculos", err);
                alert("Error al leer el archivo JSON.");
            }
        };
        reader.readAsText(file);

        // Reset input
        e.target.value = null;
    }, [isRunning, stopPlayback]);

    // =========================================================================
    // HANDLERS - Missions
    // =========================================================================

    const handleAddMission = useCallback(() => {
        const cw = canvasBaseSize.width || 800;
        const ch = canvasBaseSize.height || 387;
        const sizePx = unitToPx(4); // 4cm default size
        const pos = pxToMmPoint(cw / 2, ch / 2, cw, ch);
        const sizeMm = sizePx * MAT_MM.w / cw;
        const colors = ['#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#f59e0b', '#14b8a6'];
        const colorIndex = Math.floor(Math.random() * colors.length);
        const newMission = {
            id: uid('mission'),
            x: pos.x,
            y: pos.y,
            size: sizeMm,
            color: colors[colorIndex],
            shape: 'circle',
            label: `M${missions.length + 1}`,
            rotation: 0,
            opacity: 0.7
        };
        setMissions(prev => [...prev, newMission]);
        setSelectedMissionId(newMission.id);
        // Deselect obstacle when adding mission
        setSelectedObstacleId(null);
    }, [canvasBaseSize, unitToPx, missions.length]);

    const handleUpdateMission = useCallback((id, newProps) => {
        const cw = canvasBaseSize.width || 800;
        const ch = canvasBaseSize.height || 387;
        setMissions(prev => prev.map(m => {
            if (m.id !== id) return m;
            const updates = { ...newProps };
            if (newProps.x !== undefined && newProps.y !== undefined) {
                const pos = pxToMmPoint(newProps.x, newProps.y, cw, ch);
                updates.x = pos.x;
                updates.y = pos.y;
            }
            if (newProps.size !== undefined) updates.size = newProps.size * MAT_MM.w / cw;
            return { ...m, ...updates };
        }));
    }, [canvasBaseSize.width, canvasBaseSize.height]);

    const handleDeleteMission = useCallback(() => {
        if (!selectedMissionId) return;
        setMissions(prev => prev.filter(m => m.id !== selectedMissionId));
        setSelectedMissionId(null);
    }, [selectedMissionId]);

    const handleSelectMission = useCallback((id) => {
        setSelectedMissionId(id);
        if (id) {
            setSelectedNode(null);
            setSelectedObstacleId(null);
        }
    }, [setSelectedNode]);

    const handleExportMissions = useCallback(() => {
        const data = {
            version: "1.0",
            type: "wro-missions",
            timestamp: Date.now(),
            coordSystem: 'mm',
            missions
        };
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `misiones_campo.json`;
        a.click();
        URL.revokeObjectURL(url);
    }, [missions]);

    const handleImportMissions = useCallback((e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (evt) => {
            try {
                const data = JSON.parse(evt.target.result);
                if (!data.missions || !Array.isArray(data.missions)) {
                    alert("Archivo inválido: No se encontró la lista de misiones.");
                    return;
                }

                const missionsToNormalize = data.coordSystem === 'mm'
                    ? data.missions
                    : (() => {
                        const cw = 800;
                        const ch = Math.floor((800 * MAT_MM.h) / MAT_MM.w);
                        return data.missions.map(m => {
                            const pos = pxToMmPoint(m.x, m.y, cw, ch);
                            return {
                                ...m,
                                x: pos.x,
                                y: pos.y,
                                size: typeof m.size === 'number' && m.size > 0 ? m.size * MAT_MM.w / cw : 40
                            };
                        });
                    })();

                // Validate and normalize each mission
                const normalizedMissions = missionsToNormalize.map((m, index) => {
                    // Validate required fields
                    if (typeof m.x !== 'number' || typeof m.y !== 'number') {
                        console.warn(`Mission ${index} missing position, using default`);
                        return null;
                    }

                    // Create normalized mission with defaults for missing fields
                    return {
                        id: m.id || uid('mission'),
                        x: m.x,
                        y: m.y,
                        size: typeof m.size === 'number' && m.size > 0 ? m.size : 40,
                        color: m.color || '#22c55e',
                        shape: ['circle', 'square', 'triangle', 'star', 'flag'].includes(m.shape) ? m.shape : 'circle',
                        label: m.label || '',
                        rotation: typeof m.rotation === 'number' ? m.rotation : 0,
                        opacity: typeof m.opacity === 'number' ? Math.max(0, Math.min(1, m.opacity)) : 0.7
                    };
                }).filter(m => m !== null); // Remove invalid missions

                if (normalizedMissions.length === 0) {
                    alert("No se pudieron importar misiones válidas.");
                    return;
                }

                setMissions(normalizedMissions);
                setSelectedMissionId(null);

                console.log(`Importadas ${normalizedMissions.length} misiones de ${data.missions.length} en el archivo`);
            } catch (err) {
                console.error("Error importando misiones", err);
                alert("Error al leer el archivo JSON.");
            }
        };
        reader.readAsText(file);
        e.target.value = null;
    }, []);

    // =========================================================================
    // RENDER
    // =========================================================================

    return (
        <div className="h-screen w-full bg-slate-100 flex flex-col overflow-hidden text-slate-800 font-sans selection:bg-indigo-100">
            {/* Header Area */}
            <header className="shrink-0 px-6 pt-4 pb-4 min-w-0 w-full overflow-hidden">
                <div className="max-w-[1920px] mx-auto w-full min-w-0">
                    <TopBar
                        drawMode={drawMode}
                        setDrawMode={setDrawMode}
                        snap45={snap45}
                        setSnap45={setSnap45}
                        isRunning={isRunning}
                        isPaused={isPaused}
                        playbackPhase={playbackPhase}
                        startMission={handleStartMission}
                        startMissionReverse={handleStartMissionReverse}
                        startSection={handleStartSection}
                        startSectionReverse={handleStartSectionReverse}
                        pauseResume={pauseResume}
                        stopPlayback={stopPlayback}
                        onStepPrev={handleStepPrev}
                        onStepNext={handleStepNext}
                        onReturnToStart={handleReturnToStart}
                        canStepPrev={canStepPrev || (playbackPhase === "idle" && routeData.playbackActions.length > 0)}
                        canStepNext={canStepNext || (playbackPhase === "idle" && routeData.playbackActions.length > 0)}
                        canReturnToStart={canReturnToStart}
                        canUndo={canUndo}
                        canRedo={canRedo}
                        onUndo={handleUndo}
                        onRedo={handleRedo}
                        setShowOptions={setShowOptions}
                        rulerActive={rulerActive}
                        handleRulerToggle={handleRulerToggle}
                        reverseDrawing={reverseDrawing}
                        onToggleReverse={handleToggleReverse}
                        selectedNode={selectedNode}
                        referenceMode={referenceMode}
                        onReferenceModeChange={setReferenceMode}
                        zoom={zoom}
                        onZoomIn={handleZoomIn}
                        onZoomOut={handleZoomOut}
                        onZoomReset={handleZoomReset}
                        playbackSpeed={playbackSpeed}
                        setPlaybackSpeed={setPlaybackSpeed}
                        scrubberValue={currentWaypointIndex}
                        scrubberMax={Math.max(totalWaypoints, routeData.waypoints?.length || 0)}
                        onScrubberChange={handleSeekToWaypoint}
                        scrubberDisabled={(routeData.playbackActions?.length || 0) === 0}
                        currentWaypointLabel={currentWaypointLabel}
                        onOpenShortcuts={() => setShowShortcuts(true)}
                        onAddObstacle={handleAddObstacle}
                        onExportObstacles={handleExportObstacles}
                        onImportObstacles={handleImportObstacles}
                        onAddMission={handleAddMission}
                        onExportMissions={handleExportMissions}
                        onImportMissions={handleImportMissions}
                    />
                </div>
            </header>

            {/* Main Content Area */}
            <div className="flex-1 flex overflow-hidden px-6 pb-6 gap-6 max-w-[1920px] mx-auto w-full min-w-0">

                {/* Left Panel - SECTIONS */}
                <aside style={{ 
                    width: isSectionsPanelCollapsed ? 48 : 400, 
                    flexShrink: 0, 
                    display: 'flex', 
                    flexDirection: 'column', 
                    height: '100%', 
                    overflow: 'hidden',
                    transition: 'width 0.2s ease'
                }}>
                    <SectionsPanel
                        sections={sections}
                        setSections={setSections}
                        selectedSectionId={selectedSectionId}
                        setSelectedSectionId={setSelectedSectionId}
                        addSection={addSection}
                        exportMission={exportMission}
                        importMission={importMission}
                        updateSectionActions={updateSectionActions}
                        computePoseUpToSection={(sectionId) => computePoseUpToSection(sectionsPx, initialPosePx, sectionId, unitToPx)}
                        pxToUnit={pxToUnit}
                        isCollapsed={isSectionsPanelCollapsed}
                        setIsCollapsed={setIsSectionsPanelCollapsed}
                        expandedSections={expandedSections}
                        toggleSectionExpansion={toggleSectionExpansion}
                        toggleSectionVisibility={toggleSectionVisibility}
                        unit={unit}
                        beginTransaction={beginTransaction}
                        commitTransaction={commitTransaction}
                    />
                </aside>

                {/* Center Panel - CANVAS */}
                <main className="canvas-stage flex-1 relative overflow-hidden flex flex-col min-w-0">
                    <div
                        ref={containerRef}
                        className="canvas-stage__frame relative w-full h-full overflow-hidden flex flex-col items-center justify-center"
                    >
                        <div className="absolute inset-0 z-0 flex items-center justify-center">
                            <CanvasBoard
                            fieldKey={fieldKey}
                            bgImage={bgImage}
                            bgOpacity={bgOpacity}
                            grid={grid}
                            unit={unit}
                            robot={robot}
                            robotImgObj={robotImgObj}
                            sections={sectionsPx}
                            setSections={setSections}
                            beginTransaction={beginTransaction}
                            commitTransaction={commitTransaction}
                            cancelTransaction={cancelTransaction}
                            pxToMmPointForCanvas={pxToMmPointForCanvas}
                            recalcSectionsAndConvertToMm={recalcSectionsAndConvertToMm}
                            selectedSectionId={selectedSectionId}
                            setSelectedSectionId={setSelectedSectionId}
                            initialPose={initialPosePx}
                            setInitialPose={setInitialPoseFromPx}
                            playPose={playPose}
                            displayPose={displayPose}
                            isRunning={isRunning}
                            showPlaybackOverlay={showPlaybackOverlay}
                            playbackPhase={playbackPhase}
                            currentWaypointIndex={currentWaypointIndex}
                            totalWaypoints={totalWaypoints}
                            drawMode={drawMode}
                            setDrawMode={setDrawMode}
                            rulerActive={rulerActive}
                            rulerPoints={rulerPoints}
                            setRulerPoints={setRulerPoints}
                            snapGrid={snapGrid}
                            snap45={snap45}
                            setSnap45={setSnap45}
                            referenceMode={referenceMode}
                            setReferenceMode={setReferenceMode}
                            reverseDrawing={reverseDrawing}
                            setReverseDrawing={setReverseDrawing}
                            zoom={zoom}
                            canvasBaseSize={canvasBaseSize}
                            setCanvasBaseSize={setCanvasBaseSize}
                            ghost={ghost}
                            setGhost={setGhost}
                            dragging={dragging}
                            setDragging={setDragging}
                            hoverNode={hoverNode}
                            // Obstacles
                            obstacles={obstaclesPx}
                            onUpdateObstacle={handleUpdateObstacle}
                            selectedObstacleId={selectedObstacleId}
                            onSelectObstacle={handleSelectObstacle}
                            onDeleteObstacle={handleDeleteObstacle}
                            collisionPadding={collisionPadding}
                            preventCollisions={preventCollisions}

                            // Missions
                            missions={missionsPx}
                            onUpdateMission={handleUpdateMission}
                            selectedMissionId={selectedMissionId}
                            onSelectMission={handleSelectMission}
                            onDeleteMission={handleDeleteMission}

                            // Other props
                            setHoverNode={setHoverNode}
                            draggingStart={draggingStart}
                            setDraggingStart={setDraggingStart}
                            cursorGuide={cursorGuide}
                            setCursorGuide={setCursorGuide}
                            cursorGuideColor={cursorGuideColor}
                            cursorGuideLineWidth={cursorGuideLineWidth}
                            drawSessionRef={drawSessionRef}
                            drawThrottleRef={drawThrottleRef}
                            rightEraseTimerRef={rightEraseTimerRef}
                            rightPressActiveRef={rightPressActiveRef}
                            actionCursorRef={actionCursorRef}
                            unitToPx={unitToPx}
                            pxToUnit={pxToUnit}
                            computePoseUpToSection={(_, __, sectionId, unitToPx) =>
                                computePoseUpToSection(sectionsPx, initialPosePx, sectionId, unitToPx)
                            }
                            handleContextMenu={handleContextMenu}
                            removeLastPointFromCurrentSection={removeLastPointFromCurrentSection}
                            setGrid={setGrid}
                            isSettingOrigin={isSettingOrigin}
                            setIsSettingOrigin={setIsSettingOrigin}
                            addSection={addSection}
                            ghostRobotOpacity={ghostRobotOpacity}
                            ghostOpacityOverride={ghostOpacityOverride}
                            setGhostOpacityOverride={setGhostOpacityOverride}
                            robotImageRotation={robotImageRotation}
                            setZoom={setZoom}
                            pan={pan}
                            setPan={setPan}
                            // Pass calculated path segments for optional overlay rendering
                            calculatedPathSegments={routeData.pathSegments}
                            // Selected node for editing
                            selectedNode={selectedNode}
                            setSelectedNode={setSelectedNode}
                            // Toggle reverse handler (respects selectedNode)
                            onToggleReverse={handleToggleReverse}
                        />
                    </div>

                    {/* Floating Legend */}
                    <div style={{ position: 'absolute', bottom: 16, right: 16, zIndex: 10, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8, pointerEvents: 'none' }}>
                        <div className="option-card" style={{ padding: '0.5rem 0.75rem', display: 'flex', alignItems: 'center', gap: 8, pointerEvents: 'auto' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#6366f1' }}></span>
                                <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#475569' }}>Centro</span>
                            </div>
                            <div style={{ width: 1, height: 12, background: 'rgba(148,163,184,0.35)' }}></div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#f97316' }}></span>
                                <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#475569' }}>Punta</span>
                            </div>
                        </div>
                        <div style={{ background: 'rgba(255,255,255,0.9)', padding: '0.35rem 0.75rem', borderRadius: 999, border: '1px solid rgba(148,163,184,0.3)', fontSize: '0.65rem', color: '#94a3b8' }}>
                            Tapete: 2362mm × 1143mm
                        </div>
                    </div>
                    </div>
                </main>

                {/* Right Panel - WAYPOINTS INSTRUCTIONS (oculto: SHOW_INSTRUCTIONS_PANEL) */}
                {SHOW_INSTRUCTIONS_PANEL && (
                <aside style={{ 
                    width: isWaypointsPanelCollapsed ? 48 : 320, 
                    flexShrink: 0, 
                    display: 'flex', 
                    flexDirection: 'column', 
                    height: '100%', 
                    overflow: 'hidden',
                    transition: 'width 0.2s ease'
                }}>
                    <WaypointsPanel
                        waypoints={routeData.waypoints}
                        instructions={routeData.instructions}
                        onDeleteSection={handleDeleteSection}
                        unit={unit}
                        isCollapsed={isWaypointsPanelCollapsed}
                        setIsCollapsed={setIsWaypointsPanelCollapsed}
                    />
                </aside>
                )}
            </div>

            <OptionsPanel
                showOptions={showOptions}
                setShowOptions={setShowOptions}
                fieldKey={fieldKey}
                setFieldKey={setFieldKey}
                bgOpacity={bgOpacity}
                setBgOpacity={setBgOpacity}
                grid={grid}
                setGrid={setGrid}
                robot={robot}
                setRobot={setRobot}
                preventCollisions={preventCollisions}
                setPreventCollisions={setPreventCollisions}
                collisionPadding={collisionPadding}
                setCollisionPadding={setCollisionPadding}
                initialPose={initialPose}
                setInitialPose={handleInitialPoseChange}
                handleBgUpload={handleBgUpload}
                handleRobotImageUpload={handleRobotImageUpload}
                setIsSettingOrigin={setIsSettingOrigin}
                unit={unit}
                onToggleUnit={toggleUnit}
                cursorGuideColor={cursorGuideColor}
                setCursorGuideColor={setCursorGuideColor}
                cursorGuideLineWidth={cursorGuideLineWidth}
                setCursorGuideLineWidth={setCursorGuideLineWidth}
                ghostRobotOpacity={ghostRobotOpacity}
                setGhostRobotOpacity={setGhostRobotOpacity}
                robotImageRotation={robotImageRotation}
                setRobotImageRotation={setRobotImageRotation}
                autoPauseAtWaypoints={autoPauseAtWaypoints}
                setAutoPauseAtWaypoints={setAutoPauseAtWaypoints}
                selectedWaypointPauseOnArrival={selectedWaypointPauseOnArrival}
                onToggleSelectedWaypointPause={handleTogglePauseOnSelectedWaypoint}
                hasSelectedWaypoint={Boolean(selectedNode)}
                fontScale={fontScale}
                onFontScaleChange={handleFontScaleChange}
                beginTransaction={beginTransaction}
                commitTransaction={commitTransaction}
            />

            {/* Robot Size Configuration Modal */}
            <RobotSizeModal
                isOpen={showRobotModal}
                robotConfig={{
                    length: robot.length,
                    width: robot.width,
                    wheelOffset: robot.wheelOffset,
                    headingDeg: initialPose.theta * RAD2DEG,
                    color: robot.color
                }}
                onSave={(config) => {
                    const initialTheta = config.headingDeg * DEG2RAD;
                    setRobot(r => ({
                        ...r,
                        length: config.length,
                        width: config.width,
                        wheelOffset: config.wheelOffset,
                        color: config.color || r.color
                    }));
                    handleInitialPoseChange(pose => ({ ...pose, theta: initialTheta }));
                    saveRobotConfig({ ...config, initialTheta, color: config.color });
                    setShowRobotModal(false);
                }}
                unit={unit}
            />

            {/* Keyboard Shortcuts Modal */}
            <ShortcutsModal
                isOpen={showShortcuts}
                onClose={() => setShowShortcuts(false)}
            />
        </div>
    );
}
