import React from 'react';
import {
    AbsoluteFill,
    Audio,
    OffthreadVideo,
    interpolate,
    spring,
    staticFile,
    useCurrentFrame,
    useVideoConfig
} from 'remotion';
import type { JourneyVideoProps, TelemetryBeat, VideoFormat } from './types';

interface FrameLayout {
    screenW: number;
    screenH: number;
    bezelPad: number;
    outerRadius: number;
    innerRadius: number;
    captionWidth: number;
    captionMinHeight: number;
    captionFontSize: number;
    headerMarginTop: number;
}

function getFrameLayout(format: VideoFormat): FrameLayout {
    if (format === 'landscape') {
        // 1920x1080 landscape studio frame housing 16:9 (1280x720) capture
        const screenW = 1408;
        const screenH = Math.round(screenW * (720 / 1280)); // 792px
        return {
            screenW,
            screenH,
            bezelPad: 14,
            outerRadius: 34,
            innerRadius: 22,
            captionWidth: 1436,
            captionMinHeight: 112,
            captionFontSize: 29,
            headerMarginTop: 24
        };
    }

    // 1080x1920 portrait mobile device bezel housing iPhone 14 (390x844) capture
    const screenW = 676;
    const screenH = Math.round(screenW * (844 / 390)); // 1463px
    return {
        screenW,
        screenH,
        bezelPad: 16,
        outerRadius: 54,
        innerRadius: 40,
        captionWidth: 936,
        captionMinHeight: 150,
        captionFontSize: 33,
        headerMarginTop: 42
    };
}

function clamp(val: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, val));
}

function computeBeatZoomProgress(
    frame: number,
    fps: number,
    beat: TelemetryBeat,
    nextBeat?: TelemetryBeat
): number {
    if (beat.zoomTarget <= 1.001) return 0;

    const startFrame = Math.max(0, Math.round((beat.timestampSec - 0.24) * fps));
    const maxEndSec = nextBeat
        ? Math.min(beat.beatEndSec, nextBeat.timestampSec - 0.28)
        : beat.beatEndSec - 0.1;
    const endFrame = Math.max(startFrame + 16, Math.round(maxEndSec * fps));

    if (frame < startFrame - 2 || frame > endFrame + 18) return 0;

    const springIn = spring({
        fps,
        frame: frame - startFrame,
        config: { damping: 22, stiffness: 130, mass: 0.85 }
    });

    const springOut =
        frame >= endFrame
            ? spring({
                  fps,
                  frame: frame - endFrame,
                  config: { damping: 22, stiffness: 130, mass: 0.85 }
              })
            : 0;

    return clamp(springIn * (1 - springOut), 0, 1);
}

function resolveCameraState(
    frame: number,
    fps: number,
    beats: TelemetryBeat[],
    screenW: number,
    screenH: number
) {
    const zoomedBeats = beats.filter((b) => b.zoomTarget > 1.001);
    if (zoomedBeats.length === 0) {
        return { scale: 1, tx: 0, ty: 0 };
    }

    let activeWeight = 0;
    let weightedNx = 0.5;
    let weightedNy = 0.5;
    let targetZoom = 1.22;

    zoomedBeats.forEach((beat, idx) => {
        const nextBeat = zoomedBeats[idx + 1];
        const w = computeBeatZoomProgress(frame, fps, beat, nextBeat);
        if (w > activeWeight) {
            activeWeight = w;
            weightedNx = (beat.x + beat.width / 2) / beat.viewportWidth;
            weightedNy = (beat.y + beat.height / 2) / beat.viewportHeight;
            targetZoom = beat.zoomTarget;
        }
    });

    const scale = 1 + (targetZoom - 1) * activeWeight;

    // Strict edge clamping prevents empty bezel margins or clipped buttons near screen edges
    const idealTx = screenW / 2 - weightedNx * screenW * scale;
    const idealTy = screenH / 2 - weightedNy * screenH * scale;
    const tx = clamp(idealTx, screenW - screenW * scale, 0);
    const ty = clamp(idealTy, screenH - screenH * scale, 0);

    return { scale, tx, ty };
}

function findActiveCaptionBeat(currentTimeSec: number, beats: TelemetryBeat[]): TelemetryBeat | null {
    for (let i = beats.length - 1; i >= 0; i--) {
        const b = beats[i];
        const start = Math.max(0, b.timestampSec - 0.14);
        const end = b.beatEndSec + 0.12;
        if (currentTimeSec >= start && currentTimeSec <= end) {
            return b;
        }
    }
    return beats[0] ?? null;
}

const HighlightOverlay: React.FC<{
    beat: TelemetryBeat;
    currentTimeSec: number;
    fps: number;
    frame: number;
    screenW: number;
    screenH: number;
}> = ({ beat, currentTimeSec, fps, frame, screenW, screenH }) => {
    if (beat.id === 'hook' || beat.highlightEndSec <= beat.timestampSec) return null;

    const startSec = Math.max(0, beat.timestampSec - 0.08);
    const endSec = beat.highlightEndSec;
    if (currentTimeSec < startSec || currentTimeSec > endSec) return null;

    const fadeIn = interpolate(
        frame,
        [Math.round(startSec * fps), Math.round(startSec * fps) + 5],
        [0, 1],
        { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
    );
    const fadeOut = interpolate(
        frame,
        [Math.round(endSec * fps) - 4, Math.round(endSec * fps)],
        [1, 0],
        { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
    );
    const opacity = fadeIn * fadeOut;

    const pad = 7;
    const scaleX = screenW / beat.viewportWidth;
    const scaleY = screenH / beat.viewportHeight;

    const bx = clamp(beat.x * scaleX - pad, 6, screenW - 24);
    const by = clamp(beat.y * scaleY - pad, 6, screenH - 24);
    const bw = Math.min(screenW - bx - 6, beat.width * scaleX + pad * 2);
    const bh = Math.min(screenH - by - 6, beat.height * scaleY + pad * 2);

    const accent = beat.isPayoff ? '#10b981' : '#f59e0b';
    const glow = beat.isPayoff ? 'rgba(16, 185, 129, 0.34)' : 'rgba(245, 158, 11, 0.36)';
    const tint = beat.isPayoff ? 'rgba(16, 185, 129, 0.11)' : 'rgba(245, 158, 11, 0.14)';

    const ny = (beat.y + beat.height / 2) / beat.viewportHeight;
    const pillHeight = 36;
    const pillEstWidth = Math.max(180, beat.calloutBadge.length * 11.5);
    const pillLeft = clamp(bx + bw / 2 - pillEstWidth / 2, 16, screenW - pillEstWidth - 16);
    const pillTop =
        ny > 0.72
            ? Math.max(16, by - 162) // Clears transient bottom thumb dock header completely
            : Math.min(screenH - pillHeight - 16, by + bh + 12);

    return (
        <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', opacity }}>
            <div
                style={{
                    position: 'absolute',
                    left: bx,
                    top: by,
                    width: bw,
                    height: bh,
                    borderRadius: 14,
                    border: `4px solid ${accent}`,
                    backgroundColor: tint,
                    boxShadow: `0 0 0 4px ${glow}, 0 10px 24px rgba(0, 0, 0, 0.28)`
                }}
            />
            <div
                style={{
                    position: 'absolute',
                    left: pillLeft,
                    top: pillTop,
                    padding: '6px 14px',
                    borderRadius: 999,
                    backgroundColor: '#0f172a',
                    border: `2px solid ${accent}`,
                    color: '#f8fafc',
                    fontSize: 18,
                    fontWeight: 700,
                    letterSpacing: '0.03em',
                    boxShadow: '0 8px 20px rgba(2, 6, 23, 0.55)',
                    whiteSpace: 'nowrap'
                }}
            >
                <span style={{ color: accent }}>{beat.calloutBadge}</span>
            </div>
        </div>
    );
};

export const JourneyVideo: React.FC<JourneyVideoProps> = ({
    title,
    subtitle,
    format,
    videoFileName,
    audioFileName,
    beats
}) => {
    const frame = useCurrentFrame();
    const { fps } = useVideoConfig();
    const currentTimeSec = frame / fps;

    const layout = getFrameLayout(format);
    const phoneW = layout.screenW + layout.bezelPad * 2;
    const phoneH = layout.screenH + layout.bezelPad * 2;

    const { scale, tx, ty } = resolveCameraState(
        frame,
        fps,
        beats,
        layout.screenW,
        layout.screenH
    );
    const activeBeat = findActiveCaptionBeat(currentTimeSec, beats);

    return (
        <AbsoluteFill
            style={{
                background:
                    'radial-gradient(1100px 900px at 50% 42%, rgba(30, 58, 138, 0.34) 0%, rgba(15, 23, 42, 0.96) 58%, #020617 100%)',
                fontFamily: "'Segoe UI', Inter, system-ui, -apple-system, sans-serif",
                color: '#f8fafc',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center'
            }}
        >
            {audioFileName ? <Audio src={staticFile(audioFileName)} /> : null}

            {/* Branded Journey Header */}
            <div
                style={{
                    marginTop: layout.headerMarginTop,
                    marginBottom: format === 'landscape' ? 14 : 20,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 5
                }}
            >
                <div
                    style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '6px 18px',
                        borderRadius: 999,
                        backgroundColor: 'rgba(15, 23, 42, 0.85)',
                        border: '1px solid rgba(245, 158, 11, 0.45)',
                        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)'
                    }}
                >
                    <span
                        style={{
                            width: 10,
                            height: 10,
                            borderRadius: 999,
                            backgroundColor: '#ef4444',
                            boxShadow: '0 0 10px #ef4444'
                        }}
                    />
                    <span
                        style={{
                            fontSize: 20,
                            fontWeight: 700,
                            letterSpacing: '0.04em',
                            color: '#f8fafc'
                        }}
                    >
                        {title}
                    </span>
                </div>
                {subtitle ? (
                    <span
                        style={{
                            fontSize: 16,
                            fontWeight: 500,
                            color: '#94a3b8',
                            letterSpacing: '0.01em'
                        }}
                    >
                        {subtitle}
                    </span>
                ) : null}
            </div>

            {/* Rounded Device / Studio Bezel */}
            <div
                style={{
                    width: phoneW,
                    height: phoneH,
                    padding: layout.bezelPad,
                    borderRadius: layout.outerRadius,
                    background: 'linear-gradient(160deg, #334155 0%, #0f172a 45%, #020617 100%)',
                    boxShadow:
                        '0 38px 90px rgba(0, 0, 0, 0.72), 0 0 0 1.5px rgba(255, 255, 255, 0.14), inset 0 1px 2px rgba(255, 255, 255, 0.2)',
                    position: 'relative',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                }}
            >
                <div
                    style={{
                        width: layout.screenW,
                        height: layout.screenH,
                        borderRadius: layout.innerRadius,
                        overflow: 'hidden',
                        position: 'relative',
                        backgroundColor: '#f8fafc'
                    }}
                >
                    <div
                        style={{
                            width: layout.screenW,
                            height: layout.screenH,
                            transformOrigin: '0 0',
                            transform: `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`,
                            position: 'relative'
                        }}
                    >
                        <OffthreadVideo
                            src={staticFile(videoFileName)}
                            style={{
                                width: layout.screenW,
                                height: layout.screenH,
                                objectFit: 'cover',
                                display: 'block'
                            }}
                        />
                        {beats.map((beat) => (
                            <HighlightOverlay
                                key={beat.id}
                                beat={beat}
                                currentTimeSec={currentTimeSec}
                                fps={fps}
                                frame={frame}
                                screenW={layout.screenW}
                                screenH={layout.screenH}
                            />
                        ))}
                    </div>
                </div>
            </div>

            {/* Synced Lower-Third Caption Bar */}
            <div
                style={{
                    marginTop: format === 'landscape' ? 16 : 26,
                    width: layout.captionWidth,
                    minHeight: layout.captionMinHeight,
                    padding: format === 'landscape' ? '14px 26px' : '18px 28px',
                    borderRadius: 22,
                    backgroundColor: 'rgba(15, 23, 42, 0.94)',
                    border: `2px solid ${
                        activeBeat?.isPayoff
                            ? 'rgba(16, 185, 129, 0.75)'
                            : 'rgba(245, 158, 11, 0.75)'
                    }`,
                    boxShadow: '0 20px 50px rgba(0, 0, 0, 0.55)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    gap: 10
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                    {beats.map((beat) => {
                        const isActive = activeBeat?.id === beat.id;
                        const isPayoffActive = isActive && beat.isPayoff;
                        return (
                            <div
                                key={beat.id}
                                style={{
                                    padding: '4px 13px',
                                    borderRadius: 999,
                                    fontSize: 15,
                                    fontWeight: 700,
                                    backgroundColor: isPayoffActive
                                        ? '#10b981'
                                        : isActive
                                          ? '#f59e0b'
                                          : 'rgba(30, 41, 59, 0.9)',
                                    color: isActive ? '#020617' : '#94a3b8',
                                    border: isActive
                                        ? 'none'
                                        : '1px solid rgba(148, 163, 184, 0.22)'
                                }}
                            >
                                {beat.stepTitle}
                            </div>
                        );
                    })}
                </div>

                <div
                    style={{
                        fontSize: layout.captionFontSize,
                        fontWeight: 700,
                        lineHeight: 1.24,
                        color: '#ffffff',
                        letterSpacing: '-0.01em'
                    }}
                >
                    {activeBeat?.captionText ?? ''}
                </div>
            </div>
        </AbsoluteFill>
    );
};
