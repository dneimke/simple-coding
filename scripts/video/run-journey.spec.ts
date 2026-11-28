import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { test, expect, chromium, type Page, type Locator } from 'playwright/test';
import { createStaticServer } from '../lib/staticServer.js';
import { ROOT_DIR, loadJourneyManifest } from './manifest-utils.mjs';

const SRC_DIR = path.join(ROOT_DIR, 'src');

interface DurationBeatMeta {
    index: number;
    id: string;
    stepTitle: string;
    rawText: string;
    spokenText: string;
    durationSec: number;
}

export interface JourneyTelemetryBeat {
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
    viewportWidth: number;
    viewportHeight: number;
    deviceScaleFactor: number;
}

function loadDurationsById(durationsPath: string): Map<string, DurationBeatMeta> {
    const map = new Map<string, DurationBeatMeta>();
    if (!fs.existsSync(durationsPath)) return map;
    try {
        const parsed = JSON.parse(fs.readFileSync(durationsPath, 'utf8'));
        for (const beat of parsed?.beats ?? []) {
            if (beat?.id && typeof beat.durationSec === 'number') {
                map.set(beat.id, beat);
            }
        }
    } catch {
        // Fall back to manifest hold defaults if durations.json is missing
    }
    return map;
}

async function injectAgentCursor(page: Page, cx: number, cy: number) {
    await page.evaluate(
        ({ initX, initY }) => {
            const existing = document.getElementById('agent-cursor');
            if (existing) existing.remove();

            const style = document.createElement('style');
            style.id = 'agent-cursor-styles';
            style.textContent = `
                #agent-cursor {
                    position: fixed;
                    left: ${initX}px;
                    top: ${initY}px;
                    width: 34px;
                    height: 34px;
                    margin-left: -17px;
                    margin-top: -17px;
                    border-radius: 9999px;
                    border: 2.5px solid #f59e0b;
                    background: radial-gradient(circle, rgba(245, 158, 11, 0.35) 0%, rgba(239, 68, 68, 0.14) 65%, transparent 100%);
                    box-shadow: 0 0 0 2.5px rgba(15, 23, 42, 0.45), 0 4px 12px rgba(245, 158, 11, 0.55);
                    pointer-events: none;
                    z-index: 99999;
                    opacity: 0;
                    transform: scale(1);
                    transition:
                        left 0.30s cubic-bezier(0.22, 1, 0.36, 1),
                        top 0.30s cubic-bezier(0.22, 1, 0.36, 1),
                        transform 0.14s ease,
                        opacity 0.18s ease,
                        box-shadow 0.14s ease,
                        border-color 0.14s ease;
                }
                #agent-cursor::after {
                    content: '';
                    position: absolute;
                    left: 50%;
                    top: 50%;
                    width: 8px;
                    height: 8px;
                    margin-left: -4px;
                    margin-top: -4px;
                    border-radius: 9999px;
                    background: #ef4444;
                    box-shadow: 0 0 6px rgba(239, 68, 68, 0.9);
                }
                #agent-cursor.is-visible {
                    opacity: 1;
                }
                #agent-cursor.is-tapping {
                    transform: scale(0.86);
                    border-color: #ef4444;
                    background: radial-gradient(circle, rgba(239, 68, 68, 0.58) 0%, rgba(245, 158, 11, 0.35) 70%, transparent 100%);
                    box-shadow: 0 0 0 8px rgba(245, 158, 11, 0.40), 0 0 20px rgba(239, 68, 68, 0.85);
                }
            `;
            document.head.appendChild(style);

            const cursor = document.createElement('div');
            cursor.id = 'agent-cursor';
            cursor.setAttribute('aria-hidden', 'true');
            document.body.appendChild(cursor);
        },
        { initX: cx, initY: cy }
    );
}

async function waitForSettledLayout(page: Page, extraMs = 100) {
    await page.evaluate(
        () =>
            new Promise<void>((resolve) => {
                requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
            })
    );
    if (extraMs > 0) {
        await page.waitForTimeout(extraMs);
    }
}

async function glideCursor(page: Page, cx: number, cy: number, durationMs = 310) {
    await page.evaluate(
        ({ x, y }) => {
            const cursor = document.getElementById('agent-cursor');
            if (!cursor) return;
            cursor.classList.add('is-visible');
            cursor.style.left = `${x}px`;
            cursor.style.top = `${y}px`;
        },
        { x: cx, y: cy }
    );
    await page.waitForTimeout(durationMs);
}

async function executeManifestStep(opts: {
    page: Page;
    locator: Locator;
    beatIndex: number;
    stepNumber: number;
    beatId: string;
    stepConfig: Record<string, any>;
    audioDurationSec: number;
    videoStartMs: number;
    viewport: { width: number; height: number };
    deviceScaleFactor: number;
}): Promise<JourneyTelemetryBeat> {
    const {
        page,
        locator,
        beatIndex,
        stepNumber,
        beatId,
        stepConfig,
        audioDurationSec,
        videoStartMs,
        viewport,
        deviceScaleFactor
    } = opts;

    await expect(locator).toBeVisible({ timeout: 5000 });
    await expect(locator).toBeEnabled({ timeout: 5000 });
    await waitForSettledLayout(page, 120);

    const rawBox = await locator.boundingBox();
    if (!rawBox) {
        throw new Error(`Could not resolve boundingBox for ${beatId} (${stepConfig.selector})`);
    }

    const x = Math.round(rawBox.x);
    const y = Math.round(rawBox.y);
    const width = Math.round(rawBox.width);
    const height = Math.round(rawBox.height);
    const clickX = Math.round(rawBox.x + rawBox.width / 2);
    const clickY = Math.round(rawBox.y + rawBox.height / 2);

    await glideCursor(page, clickX, clickY, 310);

    const timestampSec = Number(((performance.now() - videoStartMs) / 1000).toFixed(3));
    await page.evaluate(() => {
        document.getElementById('agent-cursor')?.classList.add('is-tapping');
    });

    const preClickHoldMs = Number(stepConfig.preClickHoldMs ?? 420);
    const releaseMs = 120;
    const minPostHoldMs = Number(stepConfig.postHoldMs ?? 800);
    const requiredTotalBeatMs = Math.ceil(audioDurationSec * 1000) + 380;
    const syncedPostHoldMs = Math.max(
        minPostHoldMs,
        requiredTotalBeatMs - preClickHoldMs - releaseMs
    );
    // When a step opens a transient chord dock (waitForSelectorAfter), cap postHoldMs safely inside decay
    const effectivePostHoldMs = stepConfig.waitForSelectorAfter
        ? Math.min(1150, syncedPostHoldMs)
        : syncedPostHoldMs;

    await page.waitForTimeout(preClickHoldMs);
    await locator.click();
    const clickCompleteSec = Number(((performance.now() - videoStartMs) / 1000).toFixed(3));

    await page.waitForTimeout(releaseMs);
    await page.evaluate(() => {
        document.getElementById('agent-cursor')?.classList.remove('is-tapping');
    });

    await page.waitForTimeout(effectivePostHoldMs);

    if (stepConfig.waitForSelectorAfter) {
        await page.waitForSelector(stepConfig.waitForSelectorAfter, { timeout: 4000 });
        await waitForSettledLayout(page, 150);
    }

    const beatEndSec = Number(((performance.now() - videoStartMs) / 1000).toFixed(3));
    const keepAfter = stepConfig.keepHighlightAfterClick !== false;

    return {
        index: beatIndex,
        step: stepNumber,
        id: beatId,
        stepTitle: stepConfig.stepTitle,
        label: stepConfig.stepTitle,
        calloutBadge: stepConfig.calloutBadge || stepConfig.stepTitle.toUpperCase(),
        captionText: stepConfig.caption,
        narrationText: stepConfig.narration,
        voiceoverDurationSec: audioDurationSec,
        selector: stepConfig.selector,
        timestampSec,
        clickCompleteSec,
        highlightEndSec: keepAfter
            ? Number((beatEndSec - 0.12).toFixed(3))
            : Number((clickCompleteSec - 0.04).toFixed(3)),
        beatEndSec,
        zoomTarget: Number(stepConfig.zoom ?? 1.22),
        isPayoff: false,
        clickX,
        clickY,
        x,
        y,
        width,
        height,
        viewportWidth: viewport.width,
        viewportHeight: viewport.height,
        deviceScaleFactor
    };
}

test('executes declarative video journey manifest and emits telemetry sidecar', async () => {
    test.setTimeout(90000);

    const { manifest, outputDir, formatSpec } = loadJourneyManifest(process.env.JOURNEY);
    const viewport = formatSpec.captureViewport;
    const deviceScaleFactor = formatSpec.deviceScaleFactor;

    const rawWebmPath = path.join(outputDir, 'raw-capture.webm');
    const telemetryPath = path.join(outputDir, 'telemetry.json');
    const durationsPath = path.join(outputDir, 'durations.json');

    fs.mkdirSync(outputDir, { recursive: true });
    fs.rmSync(rawWebmPath, { force: true });

    const durationsMap = loadDurationsById(durationsPath);

    const server = createStaticServer(SRC_DIR);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const { port } = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${port}`;

    const browser = await chromium.launch({ headless: true });

    try {
        const context = await browser.newContext({
            viewport,
            deviceScaleFactor
        });

        if (manifest.seedState) {
            await context.addInitScript((seed) => {
                localStorage.clear();
                const teams = Array.isArray(seed.teams)
                    ? seed.teams.map((t: { code: string; color: string }) => ({
                          code: t.code,
                          color: t.color
                      }))
                    : [
                          { code: 'FIRE', color: 'red' },
                          { code: 'PRIDE', color: 'navy' }
                      ];

                localStorage.setItem('fieldHockeyLastTeams_v1', JSON.stringify(teams));

                if (Array.isArray(seed.savedGames) && seed.savedGames.length > 0) {
                    localStorage.setItem('fieldHockeyGames_v1', JSON.stringify(seed.savedGames));
                }

                const elapsedMs = Math.max(0, Number(seed.clockSeconds ?? 0) * 1000);
                const isRunning = seed.isRunning !== false;

                localStorage.setItem(
                    'fieldHockeyCaptureDraft_v1',
                    JSON.stringify({
                        events: Array.isArray(seed.events) ? seed.events : [],
                        elapsedTime: elapsedMs,
                        runningSince: isRunning ? Date.now() : null,
                        teams,
                        activeZone: String(seed.activeZone ?? '1'),
                        selectedTeam: Number(seed.selectedTeam ?? 1),
                        updatedAt: Date.now()
                    })
                );
            }, manifest.seedState);
        }

        const page = await context.newPage();
        const targetRoute = manifest.url.startsWith('/') ? manifest.url : `/${manifest.url}`;
        await page.goto(`${baseUrl}${targetRoute}`, { waitUntil: 'networkidle' });
        await page.evaluate(() => document.fonts?.ready);

        // Suppress session-restore notification toast for clean demo presentation
        await page.evaluate(() => {
            document
                .querySelectorAll('[role="status"], .toast, #notification-container, .notification')
                .forEach((el) => el.remove());
        });

        await injectAgentCursor(
            page,
            Math.round(viewport.width / 2),
            Math.round(viewport.height / 2)
        );
        await waitForSettledLayout(page, 200);

        let firstFramePerfMs: number | null = null;
        await page.screencast.start({
            path: rawWebmPath,
            size: viewport,
            onFrame: () => {
                if (firstFramePerfMs === null) {
                    firstFramePerfMs = performance.now();
                }
            }
        });

        await page.evaluate(() => {
            document.body.dataset.recording = 'active';
        });
        await page.waitForTimeout(80);
        const videoStartMs = firstFramePerfMs ?? performance.now();

        const telemetry: JourneyTelemetryBeat[] = [];

        // 1. Hook Beat
        if (manifest.hookNarration) {
            const hookStartSec = Number(((performance.now() - videoStartMs) / 1000).toFixed(3));
            const hookAudioSec = durationsMap.get('hook')?.durationSec ?? 2.2;
            const hookHoldMs = Math.max(1650, Math.ceil(hookAudioSec * 1000) + 340);
            await page.waitForTimeout(hookHoldMs);
            const hookEndSec = Number(((performance.now() - videoStartMs) / 1000).toFixed(3));

            telemetry.push({
                index: telemetry.length,
                step: 0,
                id: 'hook',
                stepTitle: 'Intro',
                label: 'Hook',
                calloutBadge: 'LIVE SIDELINE CAPTURE',
                captionText: manifest.hookCaption || manifest.hookNarration,
                narrationText: manifest.hookNarration,
                voiceoverDurationSec: hookAudioSec,
                selector: 'body',
                timestampSec: hookStartSec,
                clickCompleteSec: hookEndSec,
                highlightEndSec: hookStartSec,
                beatEndSec: hookEndSec,
                zoomTarget: 1.0,
                isPayoff: false,
                clickX: Math.round(viewport.width / 2),
                clickY: Math.round(viewport.height / 2),
                x: 0,
                y: 0,
                width: viewport.width,
                height: viewport.height,
                viewportWidth: viewport.width,
                viewportHeight: viewport.height,
                deviceScaleFactor
            });
        }

        // 2. Dynamic Journey Steps
        for (let i = 0; i < manifest.steps.length; i++) {
            const stepCfg = manifest.steps[i];
            const beatId = `step-${i + 1}`;
            const stepAudioSec = durationsMap.get(beatId)?.durationSec ?? 1.3;
            const locator = page.locator(stepCfg.selector);

            telemetry.push(
                await executeManifestStep({
                    page,
                    locator,
                    beatIndex: telemetry.length,
                    stepNumber: i + 1,
                    beatId,
                    stepConfig: stepCfg,
                    audioDurationSec: stepAudioSec,
                    videoStartMs,
                    viewport,
                    deviceScaleFactor
                })
            );
        }

        // 3. Outro / Payoff Beat
        if (manifest.outroNarration) {
            const outroCfg = manifest.outro || {};

            if (outroCfg.triggerSelector) {
                const trigger = page.locator(outroCfg.triggerSelector);
                await expect(trigger).toBeVisible();
                const trigBox = await trigger.boundingBox();
                if (trigBox) {
                    await glideCursor(
                        page,
                        Math.round(trigBox.x + trigBox.width / 2),
                        Math.round(trigBox.y + trigBox.height / 2),
                        260
                    );
                }
                await page.evaluate(() => {
                    document.getElementById('agent-cursor')?.classList.add('is-tapping');
                });
                await page.waitForTimeout(140);
                await trigger.click();
            }

            await page.evaluate(() => {
                const cursor = document.getElementById('agent-cursor');
                cursor?.classList.remove('is-tapping');
                cursor?.classList.remove('is-visible');
            });

            let focusBox = {
                x: 0,
                y: 0,
                width: viewport.width,
                height: viewport.height
            };

            if (outroCfg.focusSelector) {
                const focusLocator = page.locator(outroCfg.focusSelector);
                await expect(focusLocator).toBeVisible({ timeout: 5000 });
                if (outroCfg.expectedText) {
                    await expect(focusLocator).toContainText(outroCfg.expectedText);
                }
                await waitForSettledLayout(page, 140);
                const resolved = await focusLocator.boundingBox();
                if (resolved) {
                    focusBox = resolved;
                }
            }

            const outroStartSec = Number(((performance.now() - videoStartMs) / 1000).toFixed(3));
            const outroAudioSec = durationsMap.get('outro')?.durationSec ?? 2.1;
            const outroHoldMs = Math.max(
                Number(outroCfg.postHoldMs ?? 2000),
                Math.ceil(outroAudioSec * 1000) + 600
            );
            await page.waitForTimeout(outroHoldMs);
            const outroEndSec = Number(((performance.now() - videoStartMs) / 1000).toFixed(3));

            const hasFocusTarget = Boolean(outroCfg.focusSelector);

            telemetry.push({
                index: telemetry.length,
                step: manifest.steps.length + 1,
                id: 'outro',
                stepTitle: outroCfg.stepTitle || '✓ Logged',
                label: outroCfg.stepTitle || 'Outro',
                calloutBadge: outroCfg.calloutBadge || '✓ READY FOR SPORTSCODE EXPORT',
                captionText: outroCfg.caption || manifest.outroCaption || manifest.outroNarration,
                narrationText: manifest.outroNarration,
                voiceoverDurationSec: outroAudioSec,
                selector: outroCfg.focusSelector || 'body',
                timestampSec: outroStartSec,
                clickCompleteSec: outroEndSec,
                highlightEndSec: hasFocusTarget
                    ? Number((outroEndSec - 0.15).toFixed(3))
                    : outroStartSec,
                beatEndSec: outroEndSec,
                zoomTarget: Number(outroCfg.zoom ?? (hasFocusTarget ? 1.22 : 1.0)),
                isPayoff: true,
                clickX: Math.round(focusBox.x + focusBox.width / 2),
                clickY: Math.round(focusBox.y + focusBox.height / 2),
                x: Math.round(focusBox.x),
                y: Math.round(focusBox.y),
                width: Math.round(focusBox.width),
                height: Math.round(focusBox.height),
                viewportWidth: viewport.width,
                viewportHeight: viewport.height,
                deviceScaleFactor
            });
        }

        await page.waitForTimeout(280);
        await page.screencast.stop();
        await context.close();

        fs.writeFileSync(telemetryPath, `${JSON.stringify(telemetry, null, 2)}\n`, 'utf8');
    } finally {
        await browser.close();
        await new Promise<void>((resolve) => server.close(() => resolve()));
        fs.rmSync(path.join(ROOT_DIR, 'test-results'), { recursive: true, force: true });
    }
});
