import React from 'react';
import { Composition } from 'remotion';
import { JourneyVideo } from './JourneyVideo';
import type { JourneyVideoProps } from './types';

const DEFAULT_PROPS: JourneyVideoProps = {
    journeyId: '3tap-goal',
    title: 'Simple Coding · Sideline Tagging',
    subtitle: 'Adelaide Fire vs NSW Pride · Single-Pass Compound Capture',
    format: 'portrait',
    durationInFrames: 360,
    videoFileName: 'raw-capture-source.mp4',
    audioFileName: 'voiceover.mp3',
    beats: []
};

export const RemotionRoot: React.FC = () => {
    return (
        <Composition
            id="JourneyVideo"
            component={JourneyVideo}
            width={1080}
            height={1920}
            fps={30}
            durationInFrames={DEFAULT_PROPS.durationInFrames}
            defaultProps={DEFAULT_PROPS}
            calculateMetadata={({ props }) => ({
                width: props.format === 'landscape' ? 1920 : 1080,
                height: props.format === 'landscape' ? 1080 : 1920,
                durationInFrames: Math.max(60, props.durationInFrames || DEFAULT_PROPS.durationInFrames)
            })}
        />
    );
};
