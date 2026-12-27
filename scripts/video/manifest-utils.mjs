import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, '../..');
export const ARTIFACTS_VIDEO_ROOT = path.join(ROOT_DIR, 'artifacts', 'video');

export const FORMAT_SPECS = {
    portrait: {
        captureViewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        upscaleSize: { width: 780, height: 1688 },
        remotionSize: { width: 1080, height: 1920 }
    },
    'portrait-desktop': {
        captureViewport: { width: 1280, height: 800 },
        deviceScaleFactor: 2,
        upscaleSize: { width: 1920, height: 1200 },
        remotionSize: { width: 1080, height: 1920 }
    },
    landscape: {
        captureViewport: { width: 1280, height: 720 },
        deviceScaleFactor: 2,
        upscaleSize: { width: 1920, height: 1080 },
        remotionSize: { width: 1920, height: 1080 }
    },
    'ipad-landscape': {
        captureViewport: { width: 1180, height: 820 },
        deviceScaleFactor: 2,
        upscaleSize: { width: 1770, height: 1230 },
        remotionSize: { width: 1920, height: 1080 }
    }
};

export function resolveJourneyPath(rawArg) {
    const candidate = rawArg || process.env.JOURNEY || 'scripts/video/journeys/3tap-goal.json';
    return path.isAbsolute(candidate) ? candidate : path.resolve(ROOT_DIR, candidate);
}

export function loadJourneyManifest(rawArg) {
    const manifestPath = resolveJourneyPath(rawArg);
    if (!fs.existsSync(manifestPath)) {
        throw new Error(`Journey manifest not found: ${manifestPath}`);
    }

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

    if (!manifest.id || !/^[a-z0-9-]+$/.test(manifest.id)) {
        throw new Error(`Invalid or missing journey "id" in ${manifestPath}`);
    }
    if (!manifest.title) {
        throw new Error(`Missing "title" in ${manifestPath}`);
    }
    if (!FORMAT_SPECS[manifest.format]) {
        throw new Error(
            `Invalid "format" (${manifest.format}) in ${manifestPath}; expected one of: ${Object.keys(FORMAT_SPECS).join(', ')}.`
        );
    }
    if (!manifest.url) {
        throw new Error(`Missing "url" in ${manifestPath}`);
    }
    if (!Array.isArray(manifest.steps) || manifest.steps.length === 0) {
        throw new Error(`Journey ${manifest.id} must define at least 1 step in "steps".`);
    }

    manifest.steps.forEach((step, idx) => {
        const requiredFields = ['selector', 'stepTitle', 'caption', 'narration', 'zoom', 'postHoldMs'];
        for (const field of requiredFields) {
            if (step[field] === undefined || step[field] === null || step[field] === '') {
                throw new Error(`Step ${idx + 1} in ${manifest.id} is missing required field "${field}".`);
            }
        }
    });

    const outputDir = path.join(ARTIFACTS_VIDEO_ROOT, manifest.id);
    const formatSpec = FORMAT_SPECS[manifest.format];

    return {
        manifestPath,
        manifest,
        outputDir,
        formatSpec
    };
}

/**
 * Expands a journey manifest into an ordered sequence of narration beats:
 *   [hook, ...steps, outro]
 */
export function extractNarrationBeats(manifest) {
    const beats = [];

    if (manifest.hookNarration) {
        beats.push({
            index: 0,
            id: 'hook',
            stepTitle: 'Intro',
            rawText: manifest.hookNarration
        });
    }

    manifest.steps.forEach((step, i) => {
        beats.push({
            index: beats.length,
            id: `step-${i + 1}`,
            stepIndex: i,
            stepTitle: step.stepTitle,
            rawText: step.narration
        });
    });

    if (manifest.outroNarration) {
        beats.push({
            index: beats.length,
            id: 'outro',
            stepTitle: manifest.outro?.stepTitle || '✓ Done',
            rawText: manifest.outroNarration
        });
    }

    return beats;
}
