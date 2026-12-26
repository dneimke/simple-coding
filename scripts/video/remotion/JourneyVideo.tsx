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
import type {
    JourneyVideoProps,
    SubInteractionTarget,
    TelemetryBeat,
    VideoFormat
} from './types';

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
    headerMarginBottom: number;
    captionMarginTop: number;
    isIpadLandscape: boolean;
}

function getFrameLayout(format: VideoFormat): FrameLayout {
    if (format === 'ipad-landscape') {
        // 1920x1080 studio canvas housing authentic iPad Air / Pro in landscape (1180:820 aspect ratio)
        const screenH = 760;
        const screenW = Math.round(screenH * (1180 / 820)); // 1094px
        return {
            screenW,
            screenH,
            bezelPad: 20,
            outerRadius: 38,
            innerRadius: 22,
            captionWidth: 1260,
            captionMinHeight: 112,
            captionFontSize: 28,
            headerMarginTop: 18,
            headerMarginBottom: 12,
            captionMarginTop: 14,
            isIpadLandscape: true
        };
    }

    if (format === 'landscape') {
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
            headerMarginTop: 22,
            headerMarginBottom: 12,
            captionMarginTop: 14,
            isIpadLandscape: false
        };
    }

    // 1080x1920 Instagram Reel safe-zone layout:
    // Top >=165px clear of Reels header; bottom >=400px clear of caption/audio UI;
    // captionWidth 820px leaves 130px margins clear of right-side action icons.
    const screenH = 1100;
    const screenW = Math.round(screenH * (390 / 844)); // 508px
    return {
        screenW,
        screenH,
        bezelPad: 12,
        outerRadius: 44,
        innerRadius: 32,
        captionWidth: 820,
        captionMinHeight: 124,
        captionFontSize: 28,
        headerMarginTop: 165,
        headerMarginBottom: 14,
        captionMarginTop: 18,
        isIpadLandscape: false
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
        ? Math.min(beat.beatEndSec, nextBeat.timestampSec - 0.24)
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

/**
 * Smoothly blends camera focus across multi-tap subTargets (e.g. ZONE 3 -> A25E) within a single beat.
 */
function resolveBeatFocusNormalized(
    frame: number,
    fps: number,
    beat: TelemetryBeat
): { nx: number; ny: number } {
    const subs = beat.subTargets;
    if (!subs || subs.length <= 1) {
        return {
            nx: (beat.x + beat.width / 2) / beat.viewportWidth,
            ny: (beat.y + beat.height / 2) / beat.viewportHeight
        };
    }

    let cx = subs[0].x + subs[0].width / 2;
    let cy = subs[0].y + subs[0].height / 2;

    for (let i = 1; i < subs.length; i++) {
        const subStartFrame = Math.max(0, Math.round((subs[i].timestampSec - 0.14) * fps));
        if (frame >= subStartFrame) {
            const p = spring({
                fps,
                frame: frame - subStartFrame,
                config: { damping: 24, stiffness: 150, mass: 0.8 }
            });
            const nextCx = subs[i].x + subs[i].width / 2;
            const nextCy = subs[i].y + subs[i].height / 2;
            cx = cx + (nextCx - cx) * p;
            cy = cy + (nextCy - cy) * p;
        }
    }

    return {
        nx: cx / beat.viewportWidth,
        ny: cy / beat.viewportHeight
    };
}

function resolveCameraState(
    frame: number,
    fps: number,
    beats: TelemetryBeat[],
    screenW: number,
    screenH: number,
    format: VideoFormat
) {
    // Portrait mobile captures fit 100% of the 390x844 UI inside the bezel without horizontal clipping.
    if (format === 'portrait') {
        return { scale: 1, tx: 0, ty: 0 };
    }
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
            const focus = resolveBeatFocusNormalized(frame, fps, beat);
            weightedNx = focus.nx;
            weightedNy = focus.ny;
            targetZoom = beat.zoomTarget;
        }
    });

    const scale = 1 + (targetZoom - 1) * activeWeight;

    const idealTx = screenW / 2 - weightedNx * screenW * scale;
    const idealTy = screenH / 2 - weightedNy * screenH * scale;
    const tx = clamp(idealTx, screenW - screenW * scale, 0);
    const ty = clamp(idealTy, screenH - screenH * scale, 0);

    return { scale, tx, ty };
}

function findActiveCaptionBeat(currentTimeSec: number, beats: TelemetryBeat[]): TelemetryBeat | null {
    if (beats.length === 0) return null;
    for (let i = beats.length - 1; i >= 0; i--) {
        const start = Math.max(0, beats[i].timestampSec - 0.14);
        if (currentTimeSec >= start) {
            return beats[i];
        }
    }
    return beats[0];
}

const SingleTargetBox: React.FC<{
    target: {
        x: number;
        y: number;
        width: number;
        height: number;
        timestampSec: number;
        highlightEndSec: number;
        calloutBadge: string;
    };
    viewportWidth: number;
    viewportHeight: number;
    isPayoff: boolean;
    currentTimeSec: number;
    fps: number;
    frame: number;
    screenW: number;
    screenH: number;
}> = ({
    target,
    viewportWidth,
    viewportHeight,
    isPayoff,
    currentTimeSec,
    fps,
    frame,
    screenW,
    screenH
}) => {
    const startSec = Math.max(0, target.timestampSec - 0.08);
    const endSec = target.highlightEndSec;
    if (endSec <= target.timestampSec || currentTimeSec < startSec || currentTimeSec > endSec) {
        return null;
    }

    const fadeIn = interpolate(
        frame,
        [Math.round(startSec * fps), Math.round(startSec * fps) + 4],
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
    const scaleX = screenW / viewportWidth;
    const scaleY = screenH / viewportHeight;

    const bx = clamp(target.x * scaleX - pad, 6, screenW - 24);
    const by = clamp(target.y * scaleY - pad, 6, screenH - 24);
    const bw = Math.min(screenW - bx - 6, target.width * scaleX + pad * 2);
    const bh = Math.min(screenH - by - 6, target.height * scaleY + pad * 2);

    const accent = isPayoff ? '#10b981' : '#f59e0b';
    const glow = isPayoff ? 'rgba(16, 185, 129, 0.34)' : 'rgba(245, 158, 11, 0.36)';
    const tint = isPayoff ? 'rgba(16, 185, 129, 0.09)' : 'rgba(245, 158, 11, 0.14)';

    const ny = (target.y + target.height / 2) / viewportHeight;
    const pillHeight = 36;
    const pillEstWidth = Math.max(180, target.calloutBadge.length * 11.2);
    const pillLeft = clamp(bx + bw / 2 - pillEstWidth / 2, 16, screenW - pillEstWidth - 16);
    const pillTop =
        ny > 0.72
            ? Math.max(16, by - 162)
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
                    fontSize: 17,
                    fontWeight: 700,
                    letterSpacing: '0.03em',
                    boxShadow: '0 8px 20px rgba(2, 6, 23, 0.55)',
                    whiteSpace: 'nowrap'
                }}
            >
                <span style={{ color: accent }}>{target.calloutBadge}</span>
            </div>
        </div>
    );
};

const HighlightOverlay: React.FC<{
    beat: TelemetryBeat;
    currentTimeSec: number;
    fps: number;
    frame: number;
    screenW: number;
    screenH: number;
}> = ({ beat, currentTimeSec, fps, frame, screenW, screenH }) => {
    if (beat.id === 'hook') return null;

    const targets: SubInteractionTarget[] =
        beat.subTargets && beat.subTargets.length > 0
            ? beat.subTargets
            : [
                  {
                      selector: beat.selector,
                      calloutBadge: beat.calloutBadge,
                      timestampSec: beat.timestampSec,
                      clickCompleteSec: beat.clickCompleteSec,
                      highlightEndSec: beat.highlightEndSec,
                      clickX: beat.clickX,
                      clickY: beat.clickY,
                      x: beat.x,
                      y: beat.y,
                      width: beat.width,
                      height: beat.height
                  }
              ];

    return (
        <>
            {targets.map((target, idx) => (
                <SingleTargetBox
                    key={`${beat.id}-${idx}`}
                    target={target}
                    viewportWidth={beat.viewportWidth}
                    viewportHeight={beat.viewportHeight}
                    isPayoff={beat.isPayoff}
                    currentTimeSec={currentTimeSec}
                    fps={fps}
                    frame={frame}
                    screenW={screenW}
                    screenH={screenH}
                />
            ))}
        </>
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
    const deviceW = layout.screenW + layout.bezelPad * 2;
    const deviceH = layout.screenH + layout.bezelPad * 2;

    const { scale, tx, ty } = resolveCameraState(
        frame,
        fps,
        beats,
        layout.screenW,
        layout.screenH,
        format
    );
    const activeBeat = findActiveCaptionBeat(currentTimeSec, beats);
    const lastBeat = beats[beats.length - 1];
    const isOutroCard =
        format === 'portrait' &&
        Boolean(lastBeat) &&
        currentTimeSec > lastBeat.beatEndSec + 0.15;
    const isHookIntro = format === 'portrait' && activeBeat?.id === 'hook';

    return (
        <AbsoluteFill
            style={{
                background:
                    'radial-gradient(1200px 900px at 50% 44%, rgba(30, 58, 138, 0.36) 0%, rgba(15, 23, 42, 0.96) 58%, #020617 100%)',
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
                    marginBottom: layout.headerMarginBottom,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 4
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
                            fontSize: 19,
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
                            fontSize: 15,
                            fontWeight: 500,
                            color: '#94a3b8',
                            letterSpacing: '0.01em'
                        }}
                    >
                        {subtitle}
                    </span>
                ) : null}
            </div>

            {/* Rounded Device Bezel (iPhone Portrait / iPad Landscape / Desktop Studio) */}
            <div
                style={{
                    width: deviceW,
                    height: deviceH,
                    padding: layout.bezelPad,
                    borderRadius: layout.outerRadius,
                    background: layout.isIpadLandscape
                        ? 'linear-gradient(155deg, #475569 0%, #1e293b 22%, #090d16 70%, #020617 100%)'
                        : 'linear-gradient(160deg, #334155 0%, #0f172a 45%, #020617 100%)',
                    boxShadow:
                        '0 36px 86px rgba(0, 0, 0, 0.75), 0 0 0 2px rgba(203, 213, 225, 0.22), inset 0 1px 2px rgba(255, 255, 255, 0.25)',
                    position: 'relative',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                }}
            >
                {/* Landscape Top-Center iPad Camera Lens */}
                {layout.isIpadLandscape ? (
                    <div
                        style={{
                            position: 'absolute',
                            top: 6,
                            left: '50%',
                            transform: 'translateX(-50%)',
                            width: 8,
                            height: 8,
                            borderRadius: 999,
                            backgroundColor: '#1e293b',
                            border: '1.5px solid rgba(148, 163, 184, 0.35)',
                            boxShadow: 'inset 0 0 3px #0ea5e9'
                        }}
                    />
                ) : null}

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

                    {/* Subtle iPadOS Home Indicator Bar */}
                    {layout.isIpadLandscape ? (
                        <div
                            style={{
                                position: 'absolute',
                                bottom: 6,
                                left: '50%',
                                transform: 'translateX(-50%)',
                                width: 148,
                                height: 4,
                                borderRadius: 999,
                                backgroundColor: 'rgba(15, 23, 42, 0.26)',
                                pointerEvents: 'none'
                            }}
                        />
                    ) : null}

                    {/* Branded Portrait Intro Card */}
                    {isHookIntro ? (
                        <div
                            style={{
                                position: 'absolute',
                                inset: 0,
                                opacity: interpolate(
                                    currentTimeSec,
                                    [
                                        Math.max(0, (activeBeat?.beatEndSec ?? 2.2) - 0.25),
                                        activeBeat?.beatEndSec ?? 2.2
                                    ],
                                    [1, 0],
                                    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
                                ),
                                background:
                                    'radial-gradient(circle at 50% 42%, rgba(30, 58, 138, 0.98) 0%, rgba(15, 23, 42, 0.99) 65%, #020617 100%)',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                padding: 32,
                                textAlign: 'center',
                                gap: 16,
                                pointerEvents: 'none'
                            }}
                        >
                            <div
                                style={{
                                    width: 64,
                                    height: 4,
                                    borderRadius: 999,
                                    backgroundColor: '#f59e0b'
                                }}
                            />
                            <div
                                style={{
                                    fontSize: 40,
                                    fontWeight: 900,
                                    letterSpacing: '0.06em',
                                    color: '#f8fafc',
                                    lineHeight: 1.08,
                                    textTransform: 'uppercase'
                                }}
                            >
                                SIMPLE CODING
                            </div>
                            <div
                                style={{
                                    fontSize: 20,
                                    fontWeight: 600,
                                    color: '#fbbf24',
                                    lineHeight: 1.3,
                                    maxWidth: 420
                                }}
                            >
                                {title}
                            </div>
                        </div>
                    ) : null}

                    {/* Branded Portrait Outro Card */}
                    {isOutroCard ? (
                        <div
                            style={{
                                position: 'absolute',
                                inset: 0,
                                opacity: interpolate(
                                    currentTimeSec,
                                    [
                                        (lastBeat?.beatEndSec ?? 0) + 0.15,
                                        (lastBeat?.beatEndSec ?? 0) + 0.4
                                    ],
                                    [0, 1],
                                    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
                                ),
                                background:
                                    'radial-gradient(circle at 50% 42%, rgba(30, 58, 138, 0.98) 0%, rgba(15, 23, 42, 0.99) 65%, #020617 100%)',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                padding: '36px 28px',
                                textAlign: 'center',
                                gap: 18,
                                pointerEvents: 'none'
                            }}
                        >
                            <div
                                style={{
                                    width: 64,
                                    height: 4,
                                    borderRadius: 999,
                                    backgroundColor: '#10b981'
                                }}
                            />
                            <div
                                style={{
                                    fontSize: 14,
                                    fontWeight: 800,
                                    letterSpacing: '0.1em',
                                    color: '#34d399',
                                    textTransform: 'uppercase'
                                }}
                            >
                                SIMPLE CODING
                            </div>
                            <div
                                style={{
                                    fontSize: 30,
                                    fontWeight: 800,
                                    color: '#f8fafc',
                                    lineHeight: 1.2,
                                    maxWidth: 420
                                }}
                            >
                                Track every key play live.
                            </div>
                            <div
                                style={{
                                    fontSize: 18,
                                    fontWeight: 600,
                                    color: '#cbd5e1',
                                    lineHeight: 1.35
                                }}
                            >
                                Try it free — link in bio
                            </div>
                            <div
                                style={{
                                    marginTop: 4,
                                    padding: '10px 24px',
                                    borderRadius: 999,
                                    backgroundColor: 'rgba(16, 185, 129, 0.14)',
                                    border: '1.5px solid #10b981',
                                    color: '#34d399',
                                    fontSize: 22,
                                    fontWeight: 800,
                                    letterSpacing: '0.02em',
                                    boxShadow: '0 10px 24px rgba(0, 0, 0, 0.4)'
                                }}
                            >
                                matchlib.com
                            </div>
                        </div>
                    ) : null}
                </div>
            </div>

            {/* Synced Lower-Third Caption Bar */}
            <div
                style={{
                    marginTop: layout.captionMarginTop,
                    width: layout.captionWidth,
                    minHeight: layout.captionMinHeight,
                    padding: format === 'portrait' ? '18px 28px' : '13px 26px',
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
                    gap: 8
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    {beats.map((beat) => {
                        const isActive = activeBeat?.id === beat.id;
                        const isPayoffActive = isActive && beat.isPayoff;
                        return (
                            <div
                                key={beat.id}
                                style={{
                                    padding: '3px 12px',
                                    borderRadius: 999,
                                    fontSize: 14,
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
