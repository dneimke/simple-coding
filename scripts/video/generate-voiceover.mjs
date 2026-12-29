#!/usr/bin/env node
/**
 * Neural Voiceover Generator for declarative video journeys.
 *
 * Provider priority:
 *   1. ElevenLabs Text-to-Speech API (`eleven_v4` with automatic fallback to `eleven_multilingual_v2`)
 *      when `ELEVENLABS_API_KEY` and `ELEVENLABS_VOICE_ID` are set in env, `.env.local`, or `.env`.
 *   2. Microsoft Edge Neural TTS (`msedge-tts` npm package using `en-AU-WilliamNeural` or `en-GB-RyanNeural`) —
 *      zero API key required, natural neural prosody.
 *   3. `edge-tts` CLI fallback (if installed).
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
    [/\bQ([1-4])\b/g, 'quarter $1'],
    [/\bKPIs\b/g, 'K P eyes'],
    [/\bKPI\b/g, 'K P I']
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

/**
 * Loads `.env` and `.env.local` into `process.env` without overriding existing shell env vars.
 */
function hydrateLocalEnvFiles() {
    for (const fileName of ['.env.local', '.env']) {
        const envPath = path.join(ROOT_DIR, fileName);
        if (!fs.existsSync(envPath)) continue;

        const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
        for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line || line.startsWith('#')) continue;
            const eqIdx = line.indexOf('=');
            if (eqIdx <= 0) continue;
            const key = line.slice(0, eqIdx).trim();
            const val = line
                .slice(eqIdx + 1)
                .trim()
                .replace(/^['"]|['"]$/g, '');
            if (key && process.env[key] === undefined) {
                process.env[key] = val;
            }
        }
    }
}

function getElevenLabsConfig() {
    hydrateLocalEnvFiles();
    const apiKey = process.env.ELEVENLABS_API_KEY?.trim() || '';
    const voiceId = process.env.ELEVENLABS_VOICE_ID?.trim() || '';
    const modelId = process.env.ELEVENLABS_MODEL_ID?.trim() || 'eleven_v4';
    if (!apiKey || !voiceId) return null;
    return { apiKey, voiceId, modelId };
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

async function requestElevenLabsSpeech({ apiKey, voiceId, modelId, normalizedNarration }) {
    const response = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
        {
            method: 'POST',
            headers: {
                'xi-api-key': apiKey,
                'Content-Type': 'application/json',
                Accept: 'audio/mpeg'
            },
            body: JSON.stringify({
                text: normalizedNarration,
                model_id: modelId, // 'eleven_v4' or 'eleven_multilingual_v2'
                voice_settings: {
                    stability: 0.5,
                    similarity_boost: 0.75,
                    style: 0.2
                }
            })
        }
    );

    if (!response.ok) {
        const errText = await response.text();
        throw new Error(`ElevenLabs ${modelId} (${voiceId}) HTTP ${response.status}: ${errText}`);
    }
    return Buffer.from(await response.arrayBuffer());
}

const DEFAULT_PREMADE_VOICE_ID = 'IKne3meq5aSn9XLyUdCD'; // ElevenLabs premade "Charlie" (Australian, free-tier API eligible)

async function generateWithElevenLabs({ apiKey, voiceId, modelId }, beats, tmpDir) {
    let activeModel = modelId;
    let activeVoice = voiceId;

    for (const beat of beats) {
        const rawMp3 = path.join(tmpDir, `raw-beat-${beat.index}.mp3`);
        const finalMp3 = path.join(tmpDir, `beat-${beat.index}.mp3`);

        let audioBuffer;
        try {
            audioBuffer = await requestElevenLabsSpeech({
                apiKey,
                voiceId: activeVoice,
                modelId: activeModel,
                normalizedNarration: beat.spokenText
            });
        } catch (primaryErr) {
            const msg = String(primaryErr?.message || '');
            // Free-tier ElevenLabs accounts return 402 paid_plan_required on Community Library voices,
            // while premade voices (e.g. Charlie IKne3meq5aSn9XLyUdCD) remain available on eleven_v4.
            if (msg.includes('paid_plan_required') && activeVoice !== DEFAULT_PREMADE_VOICE_ID) {
                console.warn(
                    `ElevenLabs voice "${activeVoice}" requires a paid plan for API access; switching to premade voice "${DEFAULT_PREMADE_VOICE_ID}" (Charlie).`
                );
                activeVoice = DEFAULT_PREMADE_VOICE_ID;
                audioBuffer = await requestElevenLabsSpeech({
                    apiKey,
                    voiceId: activeVoice,
                    modelId: activeModel,
                    normalizedNarration: beat.spokenText
                });
            } else if (activeModel !== 'eleven_multilingual_v2') {
                activeModel = 'eleven_multilingual_v2';
                audioBuffer = await requestElevenLabsSpeech({
                    apiKey,
                    voiceId: activeVoice,
                    modelId: activeModel,
                    normalizedNarration: beat.spokenText
                });
            } else {
                throw primaryErr;
            }
        }

        fs.writeFileSync(rawMp3, audioBuffer);
        normalizeClipToMp3(rawMp3, finalMp3);
    }

    return { provider: `elevenlabs-${activeModel}`, voice: activeVoice };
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
    const elevenLabsCfg = getElevenLabsConfig();

    if (elevenLabsCfg) {
        try {
            providerInfo = await generateWithElevenLabs(elevenLabsCfg, beats, tmpDir);
        } catch (err) {
            console.warn(
                `ElevenLabs TTS failed (${err.message}); falling back to Microsoft Edge Neural TTS.`
            );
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
            'Neural voiceover synthesis failed: neither ElevenLabs nor Microsoft Edge Neural TTS succeeded.'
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
