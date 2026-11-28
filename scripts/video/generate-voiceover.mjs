#!/usr/bin/env node
/**
 * Neural Voiceover Generator for declarative video journeys.
 *
 * Provider priority:
 *   1. OpenAI Audio Speech API (`gpt-4o-mini-tts` with natural coaching instructions, or `tts-1-hd` fallback,
 *      voice: `cedar` or `onyx`) when OPENAI_API_KEY is present in env or .env.
 *   2. Microsoft Edge Neural TTS (`msedge-tts` npm package using `en-AU-WilliamNeural` or `en-GB-RyanNeural`) —
 *      zero API key required, natural neural prosody.
 *   3. `edge-tts` CLI (if installed) -> offline SAPI emergency fallback.
 *
 * Outputs:
 *   - artifacts/video/<id>/voiceover.mp3
 *   - artifacts/video/<id>/durations.json
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { ROOT_DIR, loadJourneyManifest, extractNarrationBeats } from './manifest-utils.mjs';

const __filename = fileURLToPath(import.meta.url);

const PRONUNCIATION_RULES = [
    [/\bSportscode\b/gi, 'Sports-code'],
    [/\bMyVA\b/g, 'My V A'],
    [/\bA25E\b/g, 'attacking 25 entry'],
    [/\bBS([1-4])\b/g, 'build-up zone $1'],
    [/\bBW([1-4])\b/g, 'ball won zone $1'],
    [/\bBW\b/g, 'ball won'],
    [/\bCE\b/g, 'circle entry'],
    [/\bAPC\b/g, 'attacking penalty corner'],
    [/\bDPC\b/g, 'defensive penalty corner'],
    [/\bPC\b/g, 'penalty corner'],
    [/\bASC\b/g, 'attacking circle'],
    [/\bAPS\b/g, 'penalty stroke'],
    [/\b1v1\b/gi, 'one v one'],
    [/\bQ([1-4])\b/g, 'quarter $1']
];

/**
 * Normalizes field hockey and video-analysis shorthand before TTS synthesis
 * while keeping visual UI captions untouched.
 */
export function normalizeDomainPronunciation(text) {
    let spoken = String(text ?? '').trim();
    for (const [pattern, replacement] of PRONUNCIATION_RULES) {
        spoken = spoken.replace(pattern, replacement);
    }
    return spoken;
}

function loadOpenAiKey() {
    if (process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.trim()) {
        return process.env.OPENAI_API_KEY.trim();
    }
    const envPath = path.join(ROOT_DIR, '.env');
    if (!fs.existsSync(envPath)) return null;

    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        const match = line.match(/^OPENAI_API_KEY\s*=\s*(.+)$/);
        if (match) {
            const cleaned = match[1].trim().replace(/^['"]|['"]$/g, '');
            if (cleaned) return cleaned;
        }
    }
    return null;
}

function hasCommand(cmd) {
    try {
        const checker = process.platform === 'win32' ? 'where.exe' : 'which';
        execFileSync(checker, [cmd], { stdio: 'pipe' });
        return true;
    } catch {
        return false;
    }
}

export function probeDurationSec(mediaPath) {
    const out = execFileSync(
        'ffprobe',
        [
            '-v',
            'error',
            '-show_entries',
            'format=duration',
            '-of',
            'default=noprint_wrappers=1:nokey=1',
            mediaPath
        ],
        { encoding: 'utf8' }
    ).trim();
    const parsed = Number.parseFloat(out);
    if (!Number.isFinite(parsed) || parsed <= 0) {
        throw new Error(`Unable to probe duration for ${mediaPath} (got "${out}")`);
    }
    return Number(parsed.toFixed(3));
}

function normalizeClipToMp3(inputPath, outputMp3Path) {
    execFileSync(
        'ffmpeg',
        [
            '-y',
            '-i',
            inputPath,
            '-af',
            'silenceremove=start_periods=1:start_silence=0.02:start_threshold=-46dB,areverse,silenceremove=start_periods=1:start_silence=0.05:start_threshold=-46dB,areverse',
            '-ar',
            '44100',
            '-ac',
            '2',
            '-c:a',
            'libmp3lame',
            '-b:a',
            '128k',
            outputMp3Path
        ],
        { stdio: 'pipe' }
    );
}

async function requestOpenAiSpeech({ apiKey, model, voice, input, instructions }) {
    const body = {
        model,
        voice,
        response_format: 'mp3',
        input,
        ...(instructions ? { instructions } : {})
    };

    const res = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(body)
    });

    if (!res.ok) {
        const errText = await res.text();
        throw new Error(`OpenAI ${model} (${voice}) HTTP ${res.status}: ${errText}`);
    }
    return Buffer.from(await res.arrayBuffer());
}

async function generateWithOpenAi(apiKey, beats, tmpDir) {
    const preferredModel = process.env.OPENAI_TTS_MODEL || 'gpt-4o-mini-tts';
    const preferredVoice = process.env.OPENAI_TTS_VOICE || 'cedar';
    const instructions =
        'Speak like a clear, composed field hockey performance coach demonstrating a fast sideline app. Crisp articulation, natural conversational cadence, no hype.';

    let activeModel = preferredModel;
    let activeVoice = preferredVoice;

    for (const beat of beats) {
        const rawMp3 = path.join(tmpDir, `raw-beat-${beat.index}.mp3`);
        const finalMp3 = path.join(tmpDir, `beat-${beat.index}.mp3`);

        let audioBuffer;
        try {
            audioBuffer = await requestOpenAiSpeech({
                apiKey,
                model: activeModel,
                voice: activeVoice,
                input: beat.spokenText,
                instructions: activeModel === 'gpt-4o-mini-tts' ? instructions : undefined
            });
        } catch (primaryErr) {
            // Automatic fallback to tts-1-hd + onyx if gpt-4o-mini-tts or cedar isn't available on the key
            activeModel = 'tts-1-hd';
            activeVoice = 'onyx';
            audioBuffer = await requestOpenAiSpeech({
                apiKey,
                model: activeModel,
                voice: activeVoice,
                input: beat.spokenText
            });
        }

        fs.writeFileSync(rawMp3, audioBuffer);
        normalizeClipToMp3(rawMp3, finalMp3);
    }

    return { provider: `openai-${activeModel}`, voice: activeVoice };
}

async function generateWithMsEdgeNeural(beats, tmpDir) {
    const candidateVoices = [
        process.env.EDGE_TTS_VOICE,
        'en-AU-WilliamNeural',
        'en-GB-RyanNeural'
    ].filter(Boolean);

    let lastErr = null;

    for (const voiceName of candidateVoices) {
        const tts = new MsEdgeTTS({ enableLogger: false });
        try {
            await tts.setMetadata(voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);

            for (const beat of beats) {
                const subDir = path.join(tmpDir, `edge-beat-${beat.index}`);
                fs.mkdirSync(subDir, { recursive: true });
                const { audioFilePath } = await tts.toFile(subDir, beat.spokenText, {
                    rate: '+3%'
                });
                const finalMp3 = path.join(tmpDir, `beat-${beat.index}.mp3`);
                normalizeClipToMp3(audioFilePath, finalMp3);
            }

            tts.close();
            return { provider: 'msedge-neural-tts', voice: voiceName };
        } catch (err) {
            lastErr = err;
            try {
                tts.close();
            } catch {}
        }
    }

    throw lastErr || new Error('msedge-tts synthesis failed.');
}

function generateWithEdgeTtsCli(beats, tmpDir) {
    const voice = process.env.EDGE_TTS_VOICE || 'en-AU-WilliamNeural';
    for (const beat of beats) {
        const rawMp3 = path.join(tmpDir, `raw-beat-${beat.index}.mp3`);
        const finalMp3 = path.join(tmpDir, `beat-${beat.index}.mp3`);
        execFileSync(
            'edge-tts',
            ['--voice', voice, '--text', beat.spokenText, '--write-media', rawMp3],
            { stdio: 'pipe' }
        );
        normalizeClipToMp3(rawMp3, finalMp3);
    }
    return { provider: 'edge-tts-cli', voice };
}

/**
 * Assembles voiceover.mp3 placing each beat's neural narration clip at its exact cue time.
 */
export function assembleTimedVoiceover({
    beatClips,
    cueTimesSec,
    totalDurationSec = null,
    outputPath
}) {
    const inputs = [];
    const filterParts = [];
    const mixLabels = [];

    beatClips.forEach((clip, idx) => {
        inputs.push('-i', clip.clipPath);
        const delayMs = Math.max(0, Math.round((cueTimesSec[idx] ?? 0) * 1000));
        const label = `a${idx}`;
        filterParts.push(`[${idx}:a]adelay=${delayMs}|${delayMs},volume=1.0[${label}]`);
        mixLabels.push(`[${label}]`);
    });

    const postMix = totalDurationSec
        ? `amix=inputs=${beatClips.length}:normalize=0,apad,atrim=0:${Number(totalDurationSec.toFixed(3))}[outa]`
        : `amix=inputs=${beatClips.length}:normalize=0,apad=pad_dur=0.4[outa]`;

    filterParts.push(`${mixLabels.join('')}${postMix}`);

    execFileSync(
        'ffmpeg',
        [
            '-y',
            ...inputs,
            '-filter_complex',
            filterParts.join(';'),
            '-map',
            '[outa]',
            '-ar',
            '44100',
            '-ac',
            '2',
            '-c:a',
            'libmp3lame',
            '-b:a',
            '128k',
            outputPath
        ],
        { stdio: 'pipe' }
    );

    return probeDurationSec(outputPath);
}

export async function generateVoiceoverForJourney(rawJourneyArg) {
    const { manifest, outputDir } = loadJourneyManifest(rawJourneyArg);
    const tmpDir = path.join(outputDir, '.tmp-voiceover');
    const voiceoverMp3Path = path.join(outputDir, 'voiceover.mp3');
    const durationsJsonPath = path.join(outputDir, 'durations.json');

    fs.mkdirSync(outputDir, { recursive: true });
    fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.mkdirSync(tmpDir, { recursive: true });

    const beats = extractNarrationBeats(manifest).map((b) => ({
        ...b,
        spokenText: normalizeDomainPronunciation(b.rawText)
    }));

    let providerInfo = null;
    const openAiKey = loadOpenAiKey();

    if (openAiKey) {
        try {
            providerInfo = await generateWithOpenAi(openAiKey, beats, tmpDir);
        } catch (err) {
            console.warn(`OpenAI neural TTS failed (${err.message}); falling back to Microsoft Edge Neural TTS.`);
        }
    }

    if (!providerInfo) {
        try {
            providerInfo = await generateWithMsEdgeNeural(beats, tmpDir);
        } catch (err) {
            console.warn(`msedge-tts failed (${err.message}); trying edge-tts CLI fallback.`);
        }
    }

    if (!providerInfo && hasCommand('edge-tts')) {
        providerInfo = generateWithEdgeTtsCli(beats, tmpDir);
    }

    if (!providerInfo) {
        throw new Error(
            'Neural voiceover synthesis failed: neither OPENAI_API_KEY nor Microsoft Edge Neural TTS succeeded.'
        );
    }

    const measuredBeats = beats.map((beat) => {
        const clipPath = path.join(tmpDir, `beat-${beat.index}.mp3`);
        const durationSec = probeDurationSec(clipPath);
        return {
            ...beat,
            clipPath,
            durationSec
        };
    });

    let cursorSec = 0.12;
    const defaultCues = measuredBeats.map((b) => {
        const start = Number(cursorSec.toFixed(3));
        cursorSec += b.durationSec + 0.55;
        return start;
    });

    const totalDurationSec = assembleTimedVoiceover({
        beatClips: measuredBeats,
        cueTimesSec: defaultCues,
        outputPath: voiceoverMp3Path
    });

    const durationsPayload = {
        journeyId: manifest.id,
        provider: providerInfo.provider,
        voice: providerInfo.voice,
        voiceoverPath: voiceoverMp3Path,
        totalDurationSec,
        beats: measuredBeats.map(({ index, id, stepTitle, rawText, spokenText, durationSec }) => ({
            index,
            id,
            stepTitle,
            rawText,
            spokenText,
            durationSec
        }))
    };

    fs.writeFileSync(durationsJsonPath, `${JSON.stringify(durationsPayload, null, 2)}\n`, 'utf8');
    return durationsPayload;
}

const isCliEntry =
    Boolean(process.argv[1]) && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isCliEntry) {
    generateVoiceoverForJourney(process.argv[2])
        .then((meta) => {
            console.log(
                `Generated neural voiceover [${meta.journeyId}] (${meta.provider} · ${meta.voice}): ${meta.voiceoverPath}`
            );
            meta.beats.forEach((b) => {
                console.log(`  [${b.id}] ${b.durationSec.toFixed(2)}s — "${b.spokenText}"`);
            });
        })
        .catch((err) => {
            console.error(`Voiceover generation failed: ${err.message}`);
            process.exit(1);
        });
}
