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

export interface SubInteractionTelemetry {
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
    subTargets?: SubInteractionTelemetry[];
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
                        left 0.24s cubic-bezier(0.22, 1, 0.36, 1),
                        top 0.24s cubic-bezier(0.22, 1, 0.36, 1),
                        transform 0.12s ease,
                        opacity 0.16s ease,
                        box-shadow 0.12s ease,
                        border-color 0.12s ease;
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

async function waitForSettledLayout(page: Page, extraMs = 80) {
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

async function glideCursor(page: Page, cx: number, cy: number, durationMs = 260) {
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

async function tapSingleTarget(opts: {
    page: Page;
    selector: string;
    calloutBadge: string;
    action?: 'click' | 'select' | 'fill' | 'focus';
    value?: string;
    scrollIntoView?: boolean | 'top' | 'center' | 'start' | 'nearest';
    scrollOffsetPx?: number;
    glideMs: number;
    preClickHoldMs: number;
    releaseMs: number;
    waitForSelectorAfter?: string;
    videoStartMs: number;
}): Promise<SubInteractionTelemetry> {
    const {
        page,
        selector,
        calloutBadge,
        action = 'click',
        value,
        scrollIntoView,
        scrollOffsetPx,
        glideMs,
        preClickHoldMs,
        releaseMs,
        waitForSelectorAfter,
        videoStartMs
    } = opts;

    const locator: Locator = page.locator(selector);
    await expect(locator).toBeVisible({ timeout: 5000 });
    if (action !== 'focus') {
        await expect(locator).toBeEnabled({ timeout: 5000 });
    }
    await waitForSettledLayout(page, 90);

    if (scrollIntoView || action === 'focus') {
        const mode = typeof scrollIntoView === 'string' ? scrollIntoView : 'start';
        const offsetPx = Number(scrollOffsetPx ?? 76);
        await locator.evaluate(
            (el, params) => {
                const rect = el.getBoundingClientRect();
                const targetY =
                    params.mode === 'center'
                        ? window.scrollY +
                          rect.top -
                          Math.max(params.offsetPx, (window.innerHeight - rect.height) / 2)
                        : window.scrollY + rect.top - params.offsetPx;
                window.scrollTo({ top: Math.max(0, targetY), behavior: 'smooth' });
            },
            { mode, offsetPx }
        );
        await page.waitForTimeout(380);
        await waitForSettledLayout(page, 90);
    }

    const rawBox = await locator.boundingBox();
    if (!rawBox) {
        throw new Error(`Could not resolve boundingBox for selector: ${selector}`);
    }

    const x = Math.round(rawBox.x);
    const y = Math.round(rawBox.y);
    const width = Math.round(rawBox.width);
    const height = Math.round(rawBox.height);
    const clickX = Math.round(rawBox.x + rawBox.width / 2);
    const clickY = Math.round(rawBox.y + rawBox.height / 2);

    if (action === 'focus') {
        await page.evaluate(() => {
            const cursor = document.getElementById('agent-cursor');
            cursor?.classList.remove('is-tapping');
            cursor?.classList.remove('is-visible');
        });
        const timestampSec = Number(((performance.now() - videoStartMs) / 1000).toFixed(3));
        if (preClickHoldMs > 0) {
            await page.waitForTimeout(preClickHoldMs);
        }
        const clickCompleteSec = Number(((performance.now() - videoStartMs) / 1000).toFixed(3));
        return {
            selector,
            calloutBadge,
            timestampSec,
            clickCompleteSec,
            highlightEndSec: clickCompleteSec,
            clickX,
            clickY,
            x,
            y,
            width,
            height
        };
    }

    await glideCursor(page, clickX, clickY, glideMs);

    const timestampSec = Number(((performance.now() - videoStartMs) / 1000).toFixed(3));
    await page.evaluate(() => {
        document.getElementById('agent-cursor')?.classList.add('is-tapping');
    });

    await page.waitForTimeout(preClickHoldMs);
    if (action === 'select') {
        await locator.selectOption(value ?? '');
    } else if (action === 'fill') {
        await locator.fill(value ?? '');
    } else {
        await locator.click();
    }
    const clickCompleteSec = Number(((performance.now() - videoStartMs) / 1000).toFixed(3));

    await page.waitForTimeout(releaseMs);
    await page.evaluate(() => {
        document.getElementById('agent-cursor')?.classList.remove('is-tapping');
    });

    if (waitForSelectorAfter) {
        await page.waitForSelector(waitForSelectorAfter, { timeout: 8000 });
        await page.waitForLoadState('load').catch(() => {});
        await page.evaluate(() => document.fonts?.ready).catch(() => {});
        const hasCursor = await page.evaluate(() => Boolean(document.getElementById('agent-cursor')));
        if (!hasCursor) {
            await injectAgentCursor(page, clickX, clickY);
        }
        await waitForSettledLayout(page, 200);
    }

    return {
        selector,
        calloutBadge,
        timestampSec,
        clickCompleteSec,
        highlightEndSec: clickCompleteSec,
        clickX,
        clickY,
        x,
        y,
        width,
        height
    };
}

async function executeManifestStep(opts: {
    page: Page;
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
        beatIndex,
        stepNumber,
        beatId,
        stepConfig,
        audioDurationSec,
        videoStartMs,
        viewport,
        deviceScaleFactor
    } = opts;

    const primaryBadge = stepConfig.calloutBadge || stepConfig.stepTitle.toUpperCase();
    const primaryTarget = await tapSingleTarget({
        page,
        selector: stepConfig.selector,
        calloutBadge: primaryBadge,
        action: stepConfig.action,
        value: stepConfig.value,
        scrollIntoView: stepConfig.scrollIntoView,
        scrollOffsetPx: stepConfig.scrollOffsetPx,
        glideMs: Number(stepConfig.glideMs ?? 270),
        preClickHoldMs: Number(stepConfig.preClickHoldMs ?? (stepConfig.action === 'focus' ? 0 : 380)),
        releaseMs: 100,
        waitForSelectorAfter: stepConfig.waitForSelectorAfter,
        videoStartMs
    });

    const subTargets: SubInteractionTelemetry[] = [primaryTarget];
    const followUps: Array<Record<string, any>> = Array.isArray(stepConfig.followUpActions)
        ? stepConfig.followUpActions
        : [];

    for (const fu of followUps) {
        const prev = subTargets[subTargets.length - 1];
        const nextSub = await tapSingleTarget({
            page,
            selector: fu.selector,
            calloutBadge: fu.calloutBadge || primaryBadge,
            action: fu.action,
            value: fu.value,
            scrollIntoView: fu.scrollIntoView,
            scrollOffsetPx: fu.scrollOffsetPx,
            glideMs: Number(fu.glideMs ?? 230),
            preClickHoldMs: Number(fu.preClickHoldMs ?? (fu.action === 'focus' ? 0 : 300)),
            releaseMs: 90,
            waitForSelectorAfter: fu.waitForSelectorAfter,
            videoStartMs
        });
        // Hand off highlight smoothly from previous target right before the next target engages
        prev.highlightEndSec = Number(Math.max(prev.clickCompleteSec, nextSub.timestampSec - 0.06).toFixed(3));
        subTargets.push(nextSub);
    }

    const elapsedSinceBeatStartMs =
        performance.now() - (videoStartMs + primaryTarget.timestampSec * 1000);
    const minPostHoldMs = Number(stepConfig.postHoldMs ?? 450);
    const requiredTotalBeatMs = Math.ceil(audioDurationSec * 1000) + 180;
    const neededPostHoldMs = Math.max(
        minPostHoldMs,
        requiredTotalBeatMs - Math.round(elapsedSinceBeatStartMs)
    );
    const effectivePostHoldMs = neededPostHoldMs;

    await page.waitForTimeout(effectivePostHoldMs);
    const beatEndSec = Number(((performance.now() - videoStartMs) / 1000).toFixed(3));

    const lastSub = subTargets[subTargets.length - 1];
    const lastConfig = followUps.length > 0 ? followUps[followUps.length - 1] : stepConfig;
    const keepLastAfterClick = lastConfig.keepHighlightAfterClick === true;
    lastSub.highlightEndSec = keepLastAfterClick
        ? Number((beatEndSec - 0.1).toFixed(3))
        : Number(Math.min(beatEndSec - 0.1, lastSub.clickCompleteSec + 0.55).toFixed(3));

    return {
        index: beatIndex,
        step: stepNumber,
        id: beatId,
        stepTitle: stepConfig.stepTitle,
        label: stepConfig.stepTitle,
        calloutBadge: primaryBadge,
        captionText: stepConfig.caption,
        narrationText: stepConfig.narration,
        voiceoverDurationSec: audioDurationSec,
        selector: stepConfig.selector,
        timestampSec: primaryTarget.timestampSec,
        clickCompleteSec: lastSub.clickCompleteSec,
        highlightEndSec: lastSub.highlightEndSec,
        beatEndSec,
        zoomTarget: Number(stepConfig.zoom ?? 1.22),
        isPayoff: false,
        clickX: primaryTarget.clickX,
        clickY: primaryTarget.clickY,
        x: primaryTarget.x,
        y: primaryTarget.y,
        width: primaryTarget.width,
        height: primaryTarget.height,
        subTargets,
        viewportWidth: viewport.width,
        viewportHeight: viewport.height,
        deviceScaleFactor
    };
}

test('executes declarative video journey manifest and emits telemetry sidecar', async () => {
    test.setTimeout(240000);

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

                const hasActiveDraft =
                    (Array.isArray(seed.events) && seed.events.length > 0) ||
                    Number(seed.clockSeconds ?? 0) > 0 ||
                    seed.isRunning === true;

                if (hasActiveDraft) {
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
                } else {
                    localStorage.removeItem('fieldHockeyCaptureDraft_v1');
                }
            }, manifest.seedState);
        }

        if (manifest.capturePopupsInSameTab) {
            await context.addInitScript(() => {
                window.open = (url?: string | URL) => {
                    if (url) {
                        window.location.assign(String(url));
                    }
                    return window;
                };
            });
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
            const hookHoldMs = Math.max(1200, Math.ceil(hookAudioSec * 1000) + 180);
            await page.waitForTimeout(hookHoldMs);
            const hookEndSec = Number(((performance.now() - videoStartMs) / 1000).toFixed(3));

            telemetry.push({
                index: telemetry.length,
                step: 0,
                id: 'hook',
                stepTitle: 'Intro',
                label: 'Hook',
                calloutBadge: 'LIVE ZONAL CAPTURE',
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
            const stepAudioSec = durationsMap.get(beatId)?.durationSec ?? 1.4;

            telemetry.push(
                await executeManifestStep({
                    page,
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
                        250
                    );
                }
                await page.evaluate(() => {
                    document.getElementById('agent-cursor')?.classList.add('is-tapping');
                });
                await page.waitForTimeout(130);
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
                const firstBox = await focusLocator.boundingBox();
                if (firstBox) {
                    focusBox = { ...firstBox };
                    if (outroCfg.focusEndSelector) {
                        const endLocator = page.locator(outroCfg.focusEndSelector);
                        if (await endLocator.isVisible()) {
                            const endBox = await endLocator.boundingBox();
                            if (endBox) {
                                const minX = Math.min(firstBox.x, endBox.x);
                                const minY = Math.min(firstBox.y, endBox.y);
                                const maxX = Math.max(
                                    firstBox.x + firstBox.width,
                                    endBox.x + endBox.width
                                );
                                const maxY = Math.max(
                                    firstBox.y + firstBox.height,
                                    endBox.y + endBox.height
                                );
                                focusBox = {
                                    x: minX,
                                    y: minY,
                                    width: maxX - minX,
                                    height: maxY - minY
                                };
                            }
                        }
                    }
                }
            }

            const outroStartSec = Number(((performance.now() - videoStartMs) / 1000).toFixed(3));
            const outroAudioSec = durationsMap.get('outro')?.durationSec ?? 2.4;
            const outroHoldMs = Math.max(
                Number(outroCfg.postHoldMs ?? 1000),
                Math.ceil(outroAudioSec * 1000) + 200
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
                zoomTarget: Number(outroCfg.zoom ?? (hasFocusTarget ? 1.2 : 1.0)),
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

        await page.waitForTimeout(120);
        await page.screencast.stop();
        await context.close();

        fs.writeFileSync(telemetryPath, `${JSON.stringify(telemetry, null, 2)}\n`, 'utf8');
    } finally {
        await browser.close();
        await new Promise<void>((resolve) => server.close(() => resolve()));
        try {
            fs.rmSync(path.join(ROOT_DIR, 'test-results'), { recursive: true, force: true });
        } catch {
            // Windows may hold a handle on test-results until Playwright exits
        }
    }
});
