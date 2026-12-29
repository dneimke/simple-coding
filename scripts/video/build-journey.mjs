#!/usr/bin/env node
/**
 * End-to-end declarative video journey builder:
 *   npm run video:build -- scripts/video/journeys/3tap-goal.json
 *
 * Pipeline stages:
 *   1. Synthesize neural voiceover + per-beat durations.json (`generate-voiceover.mjs`)
 *   2. Run Playwright journey capture synced to audio durations (`run-journey.spec.ts`)
 *   3. Lock voiceover.mp3 cue timestamps to exact recorded telemetry & render Remotion `final.mp4`
 *   4. Extract verification keyframes into `artifacts/video/<id>/frames/`
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { ROOT_DIR, loadJourneyManifest } from './manifest-utils.mjs';
import {
    generateVoiceoverForJourney,
    assembleTimedVoiceover,
    probeDurationSec
} from './generate-voiceover.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REMOTION_ENTRY = path.join(__dirname, 'remotion', 'index.ts');
const FPS = 30;

function runPlaywrightJourney(manifestPath) {
    const playwrightCli = path.join(ROOT_DIR, 'node_modules', 'playwright', 'cli.js');
    execFileSync(
        process.execPath,
        [playwrightCli, 'test', 'scripts/video/run-journey.spec.ts'],
        {
            stdio: 'inherit',
            cwd: ROOT_DIR,
            env: {
                ...process.env,
                JOURNEY: manifestPath
            }
        }
    );
}

function transcodeCaptureForRemotion(rawWebmPath, sourceMp4Path, upscaleSize) {
    execFileSync(
        'ffmpeg',
        [
            '-y',
            '-i',
            rawWebmPath,
            '-vf',
            `fps=${FPS},scale=${upscaleSize.width}:${upscaleSize.height}:flags=lanczos,unsharp=5:5:0.55:3:3:0.0`,
            '-c:v',
            'libx264',
            '-preset',
            'veryfast',
            '-crf',
            '12',
            '-g',
            '15',
            '-pix_fmt',
            'yuv420p',
            '-an',
            sourceMp4Path
        ],
        { stdio: 'pipe' }
    );
    return probeDurationSec(sourceMp4Path);
}

function lockVoiceoverToTelemetry(outputDir, beats, totalDurationSec) {
    const tmpVoiceDir = path.join(outputDir, '.tmp-voiceover');
    const voiceoverMp3Path = path.join(outputDir, 'voiceover.mp3');
    const durationsJsonPath = path.join(outputDir, 'durations.json');

    const beatClips = beats.map((b) => ({
        index: b.index,
        clipPath: path.join(tmpVoiceDir, `beat-${b.index}.mp3`)
    }));

    const allPresent = beatClips.every((c) => fs.existsSync(c.clipPath));
    if (!allPresent) {
        return fs.existsSync(voiceoverMp3Path);
    }

    const cueTimesSec = beats.map((b) => Number(b.timestampSec.toFixed(3)));
    const syncedDurationSec = assembleTimedVoiceover({
        beatClips,
        cueTimesSec,
        totalDurationSec,
        outputPath: voiceoverMp3Path
    });

    if (fs.existsSync(durationsJsonPath)) {
        const meta = JSON.parse(fs.readFileSync(durationsJsonPath, 'utf8'));
        meta.totalDurationSec = syncedDurationSec;
        meta.beats = (meta.beats || []).map((entry, idx) => ({
            ...entry,
            cueTimeSec: cueTimesSec[idx] ?? null
        }));
        fs.writeFileSync(durationsJsonPath, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
    }

    fs.rmSync(tmpVoiceDir, { recursive: true, force: true });
    return true;
}

function extractJourneyKeyframes(finalMp4Path, framesDir, beats, outroSeekSec = null) {
    fs.rmSync(framesDir, { recursive: true, force: true });
    fs.mkdirSync(framesDir, { recursive: true });

    const extracted = [];
    for (const beat of beats) {
        const safeId = beat.id.replace(/[^a-z0-9-]+/gi, '-');
        const frameName = `frame-${beat.index}-${safeId}.png`;
        const framePath = path.join(framesDir, frameName);

        const activeSpan = Math.max(0.2, beat.highlightEndSec - beat.timestampSec);
        const offset =
            beat.id === 'hook'
                ? 0.7
                : beat.isPayoff
                  ? 0.75
                  : Math.min(0.6, activeSpan * 0.45);
        const seekSec = Number((beat.timestampSec + offset).toFixed(3));

        execFileSync(
            'ffmpeg',
            [
                '-y',
                '-ss',
                String(seekSec),
                '-i',
                finalMp4Path,
                '-frames:v',
                '1',
                '-update',
                '1',
                framePath
            ],
            { stdio: 'pipe' }
        );
        extracted.push({ id: beat.id, stepTitle: beat.stepTitle, seekSec, framePath });
    }

    if (outroSeekSec !== null && outroSeekSec > 0) {
        const outroFramePath = path.join(framesDir, 'frame-outro.png');
        const seekSec = Number(outroSeekSec.toFixed(3));
        execFileSync(
            'ffmpeg',
            [
                '-y',
                '-ss',
                String(seekSec),
                '-i',
                finalMp4Path,
                '-frames:v',
                '1',
                '-update',
                '1',
                outroFramePath
            ],
            { stdio: 'pipe' }
        );
        extracted.push({
            id: 'outro',
            stepTitle: 'Outro Card',
            seekSec,
            framePath: outroFramePath
        });
    }

    return extracted;
}

const BRAND_MARK_PATH = path.join(ROOT_DIR, 'context', 'assets', 'simple-coding-mark.png');

function readBrandDisplayUrl() {
    const brandPath = path.join(ROOT_DIR, 'context', 'brand.md');
    if (!fs.existsSync(brandPath)) return 'matchlib.com';
    const content = fs.readFileSync(brandPath, 'utf8');
    const match = content.match(/Primary Public URL:\*\*\s*`([^`]+)`/i);
    return match?.[1]?.trim() || 'matchlib.com';
}

async function main() {
    const cliArgs = process.argv.slice(2);
    const renderOnly = cliArgs.includes('--render-only');
    const isReel = cliArgs.includes('--reel');
    const outFlagIdx = cliArgs.indexOf('--out');
    const explicitOutArg = outFlagIdx >= 0 ? cliArgs[outFlagIdx + 1] : null;
    const rawArg = cliArgs.find(
        (a, idx) => !a.startsWith('--') && idx !== outFlagIdx + 1
    );
    const { manifestPath, manifest, outputDir, formatSpec } = loadJourneyManifest(rawArg);

    console.log(`\n=== Building Video Journey: ${manifest.id} (${manifest.format}) ===`);

    if (!renderOnly) {
        // Stage 1: Neural Voiceover
        const voiceMeta = await generateVoiceoverForJourney(manifestPath);
        console.log(`Voiceover ready (${voiceMeta.provider} · ${voiceMeta.voice})`);

        // Stage 2: Generic Playwright Runner
        runPlaywrightJourney(manifestPath);
    }

    const rawWebmPath = path.join(outputDir, 'raw-capture.webm');
    const sourceMp4Path = path.join(outputDir, 'raw-capture-source.mp4');
    const telemetryPath = path.join(outputDir, 'telemetry.json');
    const voiceoverMp3Path = path.join(outputDir, 'voiceover.mp3');
    const propsJsonPath = path.join(outputDir, 'remotion-props.json');
    const finalMp4Path = path.join(outputDir, 'final.mp4');
    const framesDir = path.join(outputDir, 'frames');

    const beats = JSON.parse(fs.readFileSync(telemetryPath, 'utf8'));

    // Stage 3: Sync voiceover cues + Render Remotion Composition
    const sourceDurationSec = transcodeCaptureForRemotion(
        rawWebmPath,
        sourceMp4Path,
        formatSpec.upscaleSize
    );
    const hasAudio = lockVoiceoverToTelemetry(outputDir, beats, sourceDurationSec);
    const isPortraitReel =
        manifest.format === 'portrait' || manifest.format === 'portrait-desktop';
    const outroCardFrames = isPortraitReel ? 75 : 0;
    const durationInFrames = Math.max(90, Math.ceil(sourceDurationSec * FPS) + outroCardFrames);

    const stagedBrandMarkPath = path.join(outputDir, 'brand-mark.png');
    const hasBrandMark = fs.existsSync(BRAND_MARK_PATH);
    if (hasBrandMark) {
        fs.copyFileSync(BRAND_MARK_PATH, stagedBrandMarkPath);
    }

    const props = {
        journeyId: manifest.id,
        title: manifest.title,
        subtitle: manifest.subtitle || '',
        format: manifest.format,
        durationInFrames,
        videoFileName: path.basename(sourceMp4Path),
        audioFileName: hasAudio ? path.basename(voiceoverMp3Path) : '',
        brandMarkFileName: hasBrandMark ? path.basename(stagedBrandMarkPath) : '',
        displayUrl: readBrandDisplayUrl(),
        beats
    };
    fs.writeFileSync(propsJsonPath, `${JSON.stringify(props, null, 2)}\n`, 'utf8');

    const remotionCli = path.join(ROOT_DIR, 'node_modules', '@remotion', 'cli', 'remotion-cli.js');
    execFileSync(
        process.execPath,
        [
            remotionCli,
            'render',
            REMOTION_ENTRY,
            'JourneyVideo',
            finalMp4Path,
            `--public-dir=${outputDir}`,
            `--props=${propsJsonPath}`,
            '--codec=h264',
            '--crf=18',
            '--pixel-format=yuv420p'
        ],
        { stdio: 'inherit', cwd: ROOT_DIR }
    );

    // Clean intermediate Remotion transcode/props files
    fs.rmSync(sourceMp4Path, { force: true });
    fs.rmSync(propsJsonPath, { force: true });
    fs.rmSync(stagedBrandMarkPath, { force: true });

    // Stage 4: Keyframe Verification Extraction
    const outroSeekSec = isPortraitReel ? Math.max(0, durationInFrames / FPS - 0.5) : null;
    const frames = extractJourneyKeyframes(finalMp4Path, framesDir, beats, outroSeekSec);
    console.log(`\nJourney video rendered: ${finalMp4Path}`);
    frames.forEach((f) => {
        console.log(`  [${f.id} · ${f.stepTitle} @ ${f.seekSec}s] -> ${f.framePath}`);
    });

    if (isReel || explicitOutArg) {
        const destPath = explicitOutArg
            ? path.isAbsolute(explicitOutArg)
                ? explicitOutArg
                : path.resolve(ROOT_DIR, explicitOutArg)
            : path.join(ROOT_DIR, 'output', 'clips', `${manifest.id}-reel.mp4`);
        fs.mkdirSync(path.dirname(destPath), { recursive: true });
        fs.copyFileSync(finalMp4Path, destPath);
        console.log(`Copied reel deliverable: ${destPath}`);
    }
}

main().catch((err) => {
    console.error(`Video journey build failed: ${err.message}`);
    process.exit(1);
});
