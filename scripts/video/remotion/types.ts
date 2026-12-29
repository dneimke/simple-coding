export type VideoFormat = 'portrait' | 'portrait-desktop' | 'landscape' | 'ipad-landscape';

export interface SubInteractionTarget {
    selector: string;
    calloutBadge: string;
    timestampSec: number;
    clickCompleteSec: number;
    highlightEndSec: number;
    clickX: number;
    clickY: number;
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface TelemetryBeat {
    index: number;
    step: number;
    id: string;
    stepTitle: string;
    label: string;
    calloutBadge: string;
    captionText: string;
    narrationText: string;
    voiceoverDurationSec: number;
    selector: string;
    timestampSec: number;
    clickCompleteSec: number;
    highlightEndSec: number;
    beatEndSec: number;
    zoomTarget: number;
    isPayoff: boolean;
    clickX: number;
    clickY: number;
    x: number;
    y: number;
    width: number;
    height: number;
    subTargets?: SubInteractionTarget[];
    viewportWidth: number;
    viewportHeight: number;
    deviceScaleFactor: number;
}

export interface JourneyVideoProps {
    journeyId: string;
    title: string;
    subtitle: string;
    format: VideoFormat;
    durationInFrames: number;
    videoFileName: string;
    audioFileName: string;
    brandMarkFileName?: string;
    displayUrl?: string;
    outroPayoff?: string;
    outroCta?: string;
    beats: TelemetryBeat[];
}
