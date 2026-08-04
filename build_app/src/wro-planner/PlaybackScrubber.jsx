import React, { useCallback } from "react";
import "./PlaybackScrubber.css";

/**
 * Scrubber by complete waypoint index.
 * value: 0 = start, max = after last waypoint
 */
const PlaybackScrubber = ({
    value = 0,
    max = 0,
    onChange,
    disabled = false,
    label,
    currentWaypointLabel,
    variant = "toolbar",
}) => {
    const safeMax = Math.max(0, max);
    const safeValue = Math.max(0, Math.min(value, safeMax));

    const handleInput = useCallback(
        (e) => {
            const next = Number(e.target.value);
            onChange?.(next);
        },
        [onChange]
    );

    const displayLabel = label || 
        (safeValue === 0 ? "Inicio" : 
        (currentWaypointLabel || `Punto ${safeValue}/${safeMax}`));

    return (
        <div className={`playback-scrubber playback-scrubber--${variant}${disabled ? " playback-scrubber--disabled" : ""}`}>
            <span className="playback-scrubber__label">{displayLabel}</span>
            <input
                type="range"
                className="playback-scrubber__range"
                min={0}
                max={safeMax || 0}
                step={1}
                value={safeValue}
                disabled={disabled || safeMax === 0}
                onChange={handleInput}
                onInput={handleInput}
                aria-label="Progreso de reproducción por punto"
            />
        </div>
    );
};

export default PlaybackScrubber;
