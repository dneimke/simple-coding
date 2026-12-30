#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';
import { createStaticServer } from './lib/staticServer.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SRC_DIR = path.resolve(__dirname, '../src');
const OUTPUT_DIR = path.resolve(__dirname, '../.visual-proof');
const DIFF_PATH = path.resolve(__dirname, '../diff.png');

const VIEWPORTS = [
    { name: 'desktop', width: 1280, height: 800 },
    { name: 'mobile', width: 390, height: 844 }
];

const GENERATED_PNGS = new Set();

function parsePositiveInt(raw, fallback) {
    const parsed = Number.parseInt(String(raw ?? ''), 10);
    return parsed > 0 ? parsed : fallback;
}

function parseCliOptions(argv) {
    const { values } = parseArgs({
        args: argv,
        strict: false,
        options: {
            filter: { type: 'string', short: 'f', multiple: true },
            only: { type: 'string', multiple: true },
            list: { type: 'boolean', default: false },
            clean: { type: 'boolean', default: false },
            'full-page': { type: 'boolean', default: false },
            scale: { type: 'string' },
            concurrency: { type: 'string' }
        }
    });
    const rawFilters = [...(values.filter || []), ...(values.only || [])];
    const filters = rawFilters
        .flatMap(entry => String(entry).split(','))
        .map(token => token.trim().toLowerCase())
        .filter(Boolean);
    return {
        filters,
        listOnly: Boolean(values.list),
        clean: Boolean(values.clean),
        fullPage: Boolean(values['full-page']),
        scale: parsePositiveInt(values.scale, 1),
        concurrency: parsePositiveInt(values.concurrency, 4)
    };
}

const CLI_OPTIONS = parseCliOptions(process.argv.slice(2));

function shouldCaptureFullPage(vp) {
    return CLI_OPTIONS.fullPage ? true : vp.name !== 'mobile';
}

function proofPath(fileName) {
    if (fileName.endsWith('.png')) {
        GENERATED_PNGS.add(fileName);
    }
    return path.join(OUTPUT_DIR, fileName);
}

const DEFAULT_SCREENS = [
    {
        name: 'live-capture-active',
        path: '/#event-capture?mock=active',
        waitForSelector: '#coding-buttons-container button'
    },
    {
        name: 'live-capture-breakdown-panel',
        path: '/#event-capture?mock=active',
        waitForSelector: '#breakdownContent'
    },
    {
        name: 'in-game-log-active',
        path: '/#log?mock=active',
        waitForSelector: '#recentEventsList button'
    },
    {
        name: 'saved-games-matches-hub',
        path: '/#saved-games?mock=sample',
        waitForSelector: '#savedGamesList'
    },
    {
        name: 'saved-game-log',
        path: '/#log/sample-game',
        waitForSelector: '#timeline-container'
    },
    {
        name: 'saved-games-review-row',
        path: '/#saved-games?mock=sample',
        waitForSelector: '#savedGamesList .saved-game-card'
    },
    {
        name: 'match-review',
        path: '/timeline-video.html?game=sample-game&mock=sample',
        waitForSelector: '#timeline-events'
    },
    {
        name: 'configure',
        path: '/#configure',
        waitForSelector: '#configBoardPreview'
    },
    {
        name: 'help-coding-modes',
        path: '/#help',
        waitForSelector: '#help-view:not(.hidden)'
    }
];

async function captureSingleScreen(browser, baseUrl, screen, vp, results) {
    const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: CLI_OPTIONS.scale
    });
    const page = await context.newPage();
    await page.goto(`${baseUrl}${screen.path}`, { waitUntil: 'domcontentloaded' });

    if (screen.waitForSelector) {
        try {
            await page.waitForSelector(screen.waitForSelector, { timeout: 3000 });
        } catch {}
    }

    await page.waitForTimeout(400);
    const fileName = `${screen.name}-${vp.name}.png`;
    const filePath = proofPath(fileName);
    await page.screenshot({ path: filePath, fullPage: shouldCaptureFullPage(vp) });

    results.push({
        name: screen.name,
        viewport: vp.name,
        size: `${vp.width}x${vp.height}`,
        file: fileName,
        bytes: fs.statSync(filePath).size
    });

    await context.close();
}

async function captureStandardScreens(browser, baseUrl, results, screens = DEFAULT_SCREENS) {
    for (const screen of screens) {
        for (const vp of VIEWPORTS) {
            await captureSingleScreen(browser, baseUrl, screen, vp, results);
        }
    }
}

async function captureTeamSetupSnapshots(browser, baseUrl, results) {
    for (const vp of VIEWPORTS) {
        const setupCtx = await browser.newContext({
            viewport: { width: vp.width, height: vp.height },
            deviceScaleFactor: CLI_OPTIONS.scale
        });
        const setupPage = await setupCtx.newPage();
        await setupPage.goto(`${baseUrl}/#event-capture`, { waitUntil: 'domcontentloaded' });
        await setupPage.waitForSelector('#newGameButton');
        await setupPage.click('#newGameButton');
        await setupPage.waitForSelector('#teamSetupModal:not(.hidden)');
        await setupPage.waitForTimeout(300);

        const setupModalPath = proofPath(`event-capture-team-setup-${vp.name}.png`);
        await setupPage.screenshot({ path: setupModalPath, fullPage: shouldCaptureFullPage(vp) });

        const stats = fs.statSync(setupModalPath);
        results.push({
            name: 'event-capture-team-setup',
            viewport: vp.name,
            size: `${vp.width}x${vp.height}`,
            file: `event-capture-team-setup-${vp.name}.png`,
            bytes: stats.size
        });

        await setupCtx.close();
    }
}

async function captureDropdownSnapshots(browser, baseUrl, results) {
    for (const vp of VIEWPORTS) {
        const dropdownCtx = await browser.newContext({
            viewport: { width: vp.width, height: vp.height },
            deviceScaleFactor: CLI_OPTIONS.scale
        });
        const dropdownPage = await dropdownCtx.newPage();
        await dropdownPage.goto(`${baseUrl}/?mock=sample`, { waitUntil: 'domcontentloaded' });
        await dropdownPage.waitForSelector('#createMatchDropdownButton');
        await dropdownPage.click('#createMatchDropdownButton');
        await dropdownPage.waitForSelector('#createMatchMenu:not(.hidden)');
        await dropdownPage.waitForTimeout(300);

        const dropdownOpenPath = proofPath(`create-match-dropdown-open-${vp.name}.png`);
        await dropdownPage.screenshot({ path: dropdownOpenPath, fullPage: shouldCaptureFullPage(vp) });

        const stats = fs.statSync(dropdownOpenPath);
        results.push({
            name: 'create-match-dropdown-open',
            viewport: vp.name,
            size: `${vp.width}x${vp.height}`,
            file: `create-match-dropdown-open-${vp.name}.png`,
            bytes: stats.size
        });

        await dropdownCtx.close();
    }
}

async function captureCloudSyncSnapshots(browser, baseUrl, results) {
    for (const vp of VIEWPORTS) {
        const syncCtx = await browser.newContext({
            viewport: { width: vp.width, height: vp.height },
            deviceScaleFactor: CLI_OPTIONS.scale
        });
        const syncPage = await syncCtx.newPage();
        await syncPage.goto(`${baseUrl}/?mock=sample`, { waitUntil: 'domcontentloaded' });
        await syncPage.waitForSelector('#cloudSyncButton');
        await syncPage.click('#cloudSyncButton');
        await syncPage.waitForSelector('#cloudSyncModal:not(.hidden)');
        await syncPage.waitForTimeout(300);

        const syncModalPath = proofPath(`cloud-sync-modal-${vp.name}.png`);
        await syncPage.screenshot({ path: syncModalPath, fullPage: shouldCaptureFullPage(vp) });

        const stats = fs.statSync(syncModalPath);
        results.push({
            name: 'cloud-sync-modal',
            viewport: vp.name,
            size: `${vp.width}x${vp.height}`,
            file: `cloud-sync-modal-${vp.name}.png`,
            bytes: stats.size
        });

        await syncPage.evaluate(async () => {
            const syncServicePath = '/services/cloudSyncService.js';
            const { cloudSyncService } = await import(syncServicePath);
            cloudSyncService.saveConfig({ connected: true, lastSyncedAt: new Date(Date.now() - 3600000).toISOString() });
            cloudSyncService._notifyListeners('auth_required');
        });
        await syncPage.waitForTimeout(200);

        const reconnectModalPath = proofPath(`cloud-sync-reconnect-modal-${vp.name}.png`);
        await syncPage.screenshot({ path: reconnectModalPath, fullPage: shouldCaptureFullPage(vp) });
        results.push({
            name: 'cloud-sync-reconnect-modal',
            viewport: vp.name,
            size: `${vp.width}x${vp.height}`,
            file: `cloud-sync-reconnect-modal-${vp.name}.png`,
            bytes: fs.statSync(reconnectModalPath).size
        });

        await syncCtx.close();
    }
}

// fallow-ignore-next-line complexity
async function findMenuItem(page, selector, textMatch) {
    const items = await page.$$(selector);
    for (const item of items) {
        const text = await item.textContent();
        if (text && text.includes(textMatch)) return item;
    }
    return items[0] || null;
}

async function captureContinueCodingSnapshots(browser, baseUrl, results) {
    for (const vp of VIEWPORTS) {
        const continueCtx = await browser.newContext({
            viewport: { width: vp.width, height: vp.height },
            deviceScaleFactor: CLI_OPTIONS.scale
        });
        const continuePage = await continueCtx.newPage();
        await continuePage.goto(`${baseUrl}/#saved-games?mock=sample`, { waitUntil: 'domcontentloaded' });
        await continuePage.waitForSelector('.saved-game-more button[aria-haspopup="menu"]');
        await continuePage.click('.saved-game-more button[aria-haspopup="menu"]');
        await continuePage.waitForSelector('.saved-game-menu:not(.hidden)');
        await continuePage.waitForTimeout(300);

        const step1Path = proofPath(`continue-coding-step1-menu-${vp.name}.png`);
        await continuePage.screenshot({ path: step1Path, fullPage: shouldCaptureFullPage(vp) });
        results.push({
            name: 'continue-coding-step1-menu',
            viewport: vp.name,
            size: `${vp.width}x${vp.height}`,
            file: `continue-coding-step1-menu-${vp.name}.png`,
            bytes: fs.statSync(step1Path).size
        });

        const continueMenuItem = await findMenuItem(continuePage, '#savedGamesList .saved-game-menu-item', 'Continue coding');
        if (continueMenuItem) {
            await Promise.all([
                continuePage.waitForNavigation({ waitUntil: 'domcontentloaded' }),
                continueMenuItem.click()
            ]);
            await continuePage.waitForSelector('#video-coding-panel:not(.hidden)');
            await continuePage.waitForTimeout(300);

            const step2Path = proofPath(`continue-coding-step2-active-${vp.name}.png`);
            await continuePage.screenshot({ path: step2Path, fullPage: shouldCaptureFullPage(vp) });
            results.push({
                name: 'continue-coding-step2-active',
                viewport: vp.name,
                size: `${vp.width}x${vp.height}`,
                file: `continue-coding-step2-active-${vp.name}.png`,
                bytes: fs.statSync(step2Path).size
            });
        }

        await continueCtx.close();
    }
}

async function captureAppendXmlSnapshots(browser, baseUrl, results) {
    for (const vp of VIEWPORTS) {
        const appendCtx = await browser.newContext({
            viewport: { width: vp.width, height: vp.height },
            deviceScaleFactor: CLI_OPTIONS.scale
        });
        const appendPage = await appendCtx.newPage();
        await appendPage.goto(`${baseUrl}/#saved-games?mock=sample`, { waitUntil: 'domcontentloaded' });
        await appendPage.waitForSelector('#savedGamesList .saved-game-card');

        await appendPage.evaluate(async () => {
            const importUtilsPath = '/utils/importUtils.js';
            const { showAppendPreview } = await import(importUtilsPath);
            const storagePath = '/services/gameStorageManager.js';
            const { gameStorageManager } = await import(storagePath);
            const games = gameStorageManager.ensureGameIds();
            const target = games[0] || { id: 'sample', teams: 'FIRE vs TIGERS', events: [] };
            const incoming = [
                { event: 'SHOT', timeMs: 45000 },
                { event: 'TURNOVER', timeMs: 50000 },
                { event: 'CE', timeMs: 12000 }
            ];
            const previewContainer = document.getElementById('previewContainer');
            showAppendPreview(previewContainer, target, incoming);
            document.getElementById('previewModal').classList.remove('hidden');
        });
        await appendPage.waitForSelector('#previewModal:not(.hidden)');
        await appendPage.waitForTimeout(300);

        const appendModalPath = proofPath(`append-xml-preview-modal-${vp.name}.png`);
        await appendPage.screenshot({ path: appendModalPath, fullPage: shouldCaptureFullPage(vp) });
        results.push({
            name: 'append-xml-preview-modal',
            viewport: vp.name,
            size: `${vp.width}x${vp.height}`,
            file: `append-xml-preview-modal-${vp.name}.png`,
            bytes: fs.statSync(appendModalPath).size
        });

        await appendCtx.close();
    }
}

async function snapshotNewVideoTeamDialog(browser, baseUrl, results) {
    for (const vp of VIEWPORTS) {
        const ctx = await browser.newContext({
            viewport: { width: vp.width, height: vp.height },
            deviceScaleFactor: CLI_OPTIONS.scale
        });
        const page = await ctx.newPage();
        await page.goto(`${baseUrl}/timeline-video.html?new=video`, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('#teamSetupModal:not(.hidden)');
        await page.waitForTimeout(300);

        const dialogPath = proofPath(`video-new-match-teams-${vp.name}.png`);
        await page.screenshot({ path: dialogPath, fullPage: shouldCaptureFullPage(vp) });
        results.push({
            name: 'video-new-match-teams',
            viewport: vp.name,
            size: `${vp.width}x${vp.height}`,
            file: `video-new-match-teams-${vp.name}.png`,
            bytes: fs.statSync(dialogPath).size
        });

        await page.click('#teamSetupSubmit');
        await page.waitForSelector('#video-coding-panel:not(.hidden)');
        await page.waitForSelector('#edit-match-teams-btn:not(.hidden)');
        await page.waitForTimeout(300);

        const stripPath = proofPath(`video-new-match-strip-${vp.name}.png`);
        await page.screenshot({ path: stripPath, fullPage: shouldCaptureFullPage(vp) });
        results.push({
            name: 'video-new-match-strip',
            viewport: vp.name,
            size: `${vp.width}x${vp.height}`,
            file: `video-new-match-strip-${vp.name}.png`,
            bytes: fs.statSync(stripPath).size
        });

        await page.click('#quick-tags-container .quick-tag-btn');
        await page.waitForFunction(() => document.getElementById('edit-match-teams-btn')?.classList.contains('hidden'));
        await page.waitForTimeout(300);

        const taggedPath = proofPath(`video-new-match-tagged-${vp.name}.png`);
        await page.screenshot({ path: taggedPath, fullPage: shouldCaptureFullPage(vp) });
        results.push({
            name: 'video-new-match-tagged',
            viewport: vp.name,
            size: `${vp.width}x${vp.height}`,
            file: `video-new-match-tagged-${vp.name}.png`,
            bytes: fs.statSync(taggedPath).size
        });

        await ctx.close();
    }
}

async function snapshotVideoCodingSplitAndNote(videoPage, vp, results) {
    const reviewBtn = await videoPage.$('#quick-tag-review-btn');
    if (reviewBtn) await reviewBtn.click();
    await videoPage.waitForSelector('#timeline-container', { state: 'visible' });
    await videoPage.waitForSelector('#timeline-panel-header', { state: 'visible' });
    await videoPage.waitForTimeout(300);

    const splitModePath = proofPath(`video-coding-split-mode-${vp.name}.png`);
    await videoPage.screenshot({ path: splitModePath, fullPage: shouldCaptureFullPage(vp) });

    results.push({
        name: 'video-coding-split-mode',
        viewport: vp.name,
        size: `${vp.width}x${vp.height}`,
        file: `video-coding-split-mode-${vp.name}.png`,
        bytes: fs.statSync(splitModePath).size
    });

    try {
        const moreBtn = await videoPage.$('.timeline-event .timeline-event-more-btn');
        if (moreBtn) {
            await moreBtn.click({ timeout: 2000 });
            await videoPage.waitForTimeout(150);
            const noteBtn = await videoPage.$('.timeline-event .edit-note-btn');
            if (noteBtn) await noteBtn.click({ timeout: 2000 });
            await videoPage.waitForTimeout(300);
        }
    } catch {}

    const videoCodingActivePath = proofPath(`video-coding-active-${vp.name}.png`);
    await videoPage.screenshot({ path: videoCodingActivePath, fullPage: shouldCaptureFullPage(vp) });
}

async function captureVideoCodingInteractionSnapshots(browser, baseUrl, results) {
    for (const vp of VIEWPORTS) {
        const videoCtx = await browser.newContext({
            viewport: { width: vp.width, height: vp.height },
            deviceScaleFactor: CLI_OPTIONS.scale
        });
        const videoPage = await videoCtx.newPage();
        await videoPage.goto(`${baseUrl}/timeline-video.html?game=sample-game&mock=sample&mode=tag`, { waitUntil: 'domcontentloaded' });
        await videoPage.waitForSelector('#video-coding-panel:not(.hidden)');
        await videoPage.waitForSelector('.quick-tag-btn');
        
        const shotBtn = await videoPage.$('.quick-tag-btn[data-tag-id="t1-shot"]');
        if (shotBtn) await shotBtn.click();
        await videoPage.waitForTimeout(300);

        const taggingModePath = proofPath(`video-coding-tagging-mode-${vp.name}.png`);
        await videoPage.screenshot({ path: taggingModePath, fullPage: shouldCaptureFullPage(vp) });

        await snapshotVideoCodingSplitAndNote(videoPage, vp, results);

        await videoCtx.close();
    }
}

async function captureZoneSuffixSnapshots(browser, baseUrl, results) {
    for (const vp of VIEWPORTS) {
        const zoneCtx = await browser.newContext({
            viewport: { width: vp.width, height: vp.height },
            deviceScaleFactor: CLI_OPTIONS.scale
        });
        const zonePage = await zoneCtx.newPage();
        await zonePage.goto(`${baseUrl}/timeline-video.html?game=sample-game&mock=sample&mode=tag`, { waitUntil: 'domcontentloaded' });
        await zonePage.waitForSelector('#video-zone-bar:not(.hidden)');
        await zonePage.waitForSelector('.zone-button.is-active[data-zone="1"]');
        await zonePage.waitForFunction(() => {
            const label = (id) => document.querySelector(`[data-tag-id="${id}"] .tag-label`)?.textContent || '';
            return `${label('t1-bs')}|${label('t2-bs')}|${label('t1-shot')}` === 'BS1|BS4|SHOT';
        });

        const zone1Path = proofPath(`video-zone-step1-zone1-${vp.name}.png`);
        await zonePage.screenshot({ path: zone1Path, fullPage: shouldCaptureFullPage(vp) });
        const zone1Stats = fs.statSync(zone1Path);
        results.push({
            name: 'video-zone-step1-zone1',
            viewport: vp.name,
            size: `${vp.width}x${vp.height}`,
            file: `video-zone-step1-zone1-${vp.name}.png`,
            bytes: zone1Stats.size
        });

        await zonePage.click('.zone-button[data-zone="3"]');
        await zonePage.waitForFunction(() => {
            const label = (id) => document.querySelector(`[data-tag-id="${id}"] .tag-label`)?.textContent || '';
            return `${label('t1-bs')}|${label('t2-bs')}|${label('t1-shot')}` === 'BS3|BS2|SHOT';
        });

        const zone3Path = proofPath(`video-zone-step2-zone3-${vp.name}.png`);
        await zonePage.screenshot({ path: zone3Path, fullPage: shouldCaptureFullPage(vp) });
        const zone3Stats = fs.statSync(zone3Path);
        results.push({
            name: 'video-zone-step2-zone3',
            viewport: vp.name,
            size: `${vp.width}x${vp.height}`,
            file: `video-zone-step2-zone3-${vp.name}.png`,
            bytes: zone3Stats.size
        });

        const shotPath = proofPath(`video-zone-step3-shot-${vp.name}.png`);
        await zonePage.screenshot({ path: shotPath, fullPage: shouldCaptureFullPage(vp) });
        const shotStats = fs.statSync(shotPath);
        results.push({
            name: 'video-zone-step3-shot',
            viewport: vp.name,
            size: `${vp.width}x${vp.height}`,
            file: `video-zone-step3-shot-${vp.name}.png`,
            bytes: shotStats.size
        });

        await zoneCtx.close();
    }
}

async function captureVideoUrlAttachmentSnapshots(browser, baseUrl, results) {
    for (const vp of VIEWPORTS) {
        const urlCtx = await browser.newContext({
            viewport: { width: vp.width, height: vp.height },
            deviceScaleFactor: CLI_OPTIONS.scale
        });
        const urlPage = await urlCtx.newPage();

        await urlPage.goto(`${baseUrl}/timeline-video.html?game=sample-game&mock=sample`, { waitUntil: 'domcontentloaded' });
        await urlPage.waitForSelector('[data-trigger-url]');

        await urlPage.click('[data-trigger-url]');
        await urlPage.waitForSelector('#video-url-bar:not(.hidden)');
        await urlPage.waitForSelector('#video-url-input');

        await urlPage.fill('#video-url-input', 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4');
        await urlPage.waitForTimeout(300);

        const step1Path = proofPath(`video-url-step1-modal-${vp.name}.png`);
        await urlPage.screenshot({ path: step1Path, fullPage: shouldCaptureFullPage(vp) });

        await urlPage.click('#btn-load-url');
        await urlPage.waitForSelector('#video-url-bar', { state: 'hidden' });
        await urlPage.waitForSelector('#video-empty-overlay', { state: 'hidden' });
        await urlPage.waitForTimeout(500);

        const step2Path = proofPath(`video-url-step2-attached-${vp.name}.png`);
        await urlPage.screenshot({ path: step2Path, fullPage: shouldCaptureFullPage(vp) });

        await urlPage.goto(`${baseUrl}/timeline-video.html?game=sample-game`, { waitUntil: 'domcontentloaded' });
        await urlPage.waitForSelector('#video-empty-overlay', { state: 'hidden' });
        await urlPage.waitForTimeout(500);

        const step3Path = proofPath(`video-url-step3-reload-${vp.name}.png`);
        await urlPage.screenshot({ path: step3Path, fullPage: shouldCaptureFullPage(vp) });

        await urlCtx.close();
    }
}

async function runSweepScopeAndDock(sweepPage, vp) {
    await sweepPage.waitForSelector('#label-sweep-btn');
    await sweepPage.waitForSelector('#timeline-events');

    await sweepPage.click('#label-sweep-btn');
    await sweepPage.waitForSelector('#sweep-scope-dialog:not(.hidden), dialog[open]');
    await sweepPage.waitForSelector('#sweep-scope-options button');
    await sweepPage.waitForTimeout(300);

    const sweepScopePath = proofPath(`timeline-video-sweep-scope-${vp.name}.png`);
    await sweepPage.screenshot({ path: sweepScopePath, fullPage: shouldCaptureFullPage(vp) });

    const firstScopeOption = await sweepPage.$('#sweep-scope-options button');
    await firstScopeOption?.click();
    await sweepPage.waitForSelector('#sweep-dock:not(.hidden)');
    await sweepPage.waitForSelector('.sweep-action-card');
    await sweepPage.waitForTimeout(300);

    const sweepModePath = proofPath(`timeline-video-sweep-${vp.name}.png`);
    await sweepPage.screenshot({ path: sweepModePath, fullPage: shouldCaptureFullPage(vp) });

    const firstCard = await sweepPage.$('.sweep-action-card');
    await firstCard?.click();
    await sweepPage.waitForTimeout(300);

    const exitBtn = await sweepPage.$('#dock-exit-sweep-btn');
    if (exitBtn && await exitBtn.isVisible()) {
        await exitBtn.click();
        await sweepPage.waitForTimeout(300);
    }
}

async function captureLabelSweepSnapshots(browser, baseUrl, results) {
    for (const vp of VIEWPORTS) {
        const sweepCtx = await browser.newContext({
            viewport: { width: vp.width, height: vp.height },
            deviceScaleFactor: CLI_OPTIONS.scale
        });
        const sweepPage = await sweepCtx.newPage();

        await sweepPage.goto(`${baseUrl}/timeline-video.html?game=sample-game&mock=sample`, { waitUntil: 'domcontentloaded' });
        await runSweepScopeAndDock(sweepPage, vp);

        const labelledPath = proofPath(`timeline-video-labelled-timeline-${vp.name}.png`);
        await sweepPage.screenshot({ path: labelledPath, fullPage: shouldCaptureFullPage(vp) });

        const unlabelledBtn = await sweepPage.$('#show-unlabelled');
        if (unlabelledBtn) await unlabelledBtn.click();
        await sweepPage.waitForTimeout(300);

        const unlabelledFilterPath = proofPath(`timeline-video-unlabelled-filter-${vp.name}.png`);
        await sweepPage.screenshot({ path: unlabelledFilterPath, fullPage: shouldCaptureFullPage(vp) });

        await sweepCtx.close();
    }
}

async function captureHelpJumpSnapshots(browser, baseUrl, results) {
    for (const vp of VIEWPORTS) {
        const helpContext = await browser.newContext({
            viewport: { width: vp.width, height: vp.height },
            deviceScaleFactor: CLI_OPTIONS.scale
        });
        const helpPage = await helpContext.newPage();

        await helpPage.goto(`${baseUrl}/#help`, { waitUntil: 'domcontentloaded' });
        await helpPage.waitForSelector('#help-jump-bar');
        await helpPage.waitForSelector('#help-view:not(.hidden)');
        await helpPage.waitForTimeout(300);

        const boardConfigJump = await helpPage.$('#help-jump-bar a[href*="help-configuration-title"]');
        await boardConfigJump?.click();
        await helpPage.waitForTimeout(1200);

        const isHelpStillVisible = await helpPage.$eval('#help-view', el => !el.classList.contains('hidden'));
        if (!isHelpStillVisible) throw new Error('Help view was navigated away after clicking Board Configuration jump link!');

        const jumpConfigPath = proofPath(`help-jump-configuration-${vp.name}.png`);
        await helpPage.screenshot({ path: jumpConfigPath, fullPage: false });

        const sweepJump = await helpPage.$('#help-jump-bar a[href*="help-sweep-metadata-title"]');
        await sweepJump?.click();
        await helpPage.waitForTimeout(1200);

        const jumpSweepPath = proofPath(`help-jump-sweep-${vp.name}.png`);
        await helpPage.screenshot({ path: jumpSweepPath, fullPage: false });

        const modesJump = await helpPage.$('#help-jump-bar a[href*="help-overview-heading"]');
        await modesJump?.click();
        await helpPage.waitForTimeout(1200);

        const jumpModesPath = proofPath(`help-jump-coding-modes-${vp.name}.png`);
        await helpPage.screenshot({ path: jumpModesPath, fullPage: false });

        await helpPage.goto(`${baseUrl}/#help-configuration-title`, { waitUntil: 'domcontentloaded' });
        await helpPage.waitForSelector('#help-view:not(.hidden)');
        await helpPage.waitForTimeout(1000);

        const directAnchorPath = proofPath(`help-direct-anchor-${vp.name}.png`);
        await helpPage.screenshot({ path: directAnchorPath, fullPage: false });

        await helpContext.close();
    }
}

async function captureBoardImportSnapshots(browser, baseUrl, results) {
    const sampleImportBoardPath = proofPath('sample-coach-board.json');
    const sampleImportData = {
        name: 'Under-16 Pressing',
        zones: { values: ['1', '2', '3', '4'], default: '1', perspective: 'mirrored' },
        rowDefs: [
            { team: null, grids: [{ gridCols: 'grid-cols-4', buttons: [{ event: 'A25E', text: 'A25E', lead: 5, lag: 3 }, { event: 'CE', text: 'CE', lead: 5, lag: 5 }, { event: 'SHOT', text: 'SHOT', lead: 5, lag: 5 }, { event: 'GOAL', text: 'GOAL', lead: 10, lag: 10 }] }] },
            { team: 1, grids: [{ gridCols: 'grid-cols-4', buttons: [{ event: 'HIGH PRESS', text: 'HIGH PRESS', lead: 10, lag: 10 }, { event: 'HALF COURT', text: 'HALF COURT', lead: 10, lag: 10 }, { event: 'TURNOVER FOR', lead: 5, lag: 10 }, { event: 'CIRCLE ENTRY', text: 'CIRCLE ENTRY', lead: 8, lag: 5 }] }] },
            { team: 2, grids: [{ gridCols: 'grid-cols-4', buttons: [{ event: 'HIGH PRESS', text: 'HIGH PRESS', lead: 10, lag: 10 }, { event: 'HALF COURT', text: 'HALF COURT', lead: 10, lag: 10 }, { event: 'TURNOVER AG', lead: 5, lag: 10 }, { event: 'CIRCLE ENTRY', text: 'CIRCLE ENTRY', lead: 8, lag: 5 }] }] }
        ]
    };
    fs.writeFileSync(sampleImportBoardPath, JSON.stringify(sampleImportData, null, 2), 'utf8');

    for (const vp of VIEWPORTS) {
        const importContext = await browser.newContext({
            viewport: { width: vp.width, height: vp.height },
            deviceScaleFactor: CLI_OPTIONS.scale
        });
        const importPage = await importContext.newPage();

        await importPage.goto(`${baseUrl}/#configure`, { waitUntil: 'domcontentloaded' });
        await importPage.waitForSelector('#importConfigButton');
        await importPage.waitForSelector('#boardFileInput', { state: 'attached' });

        await importPage.setInputFiles('#boardFileInput', sampleImportBoardPath);
        await importPage.waitForTimeout(500);

        const configImportPath = proofPath(`configure-imported-board-${vp.name}.png`);
        await importPage.screenshot({ path: configImportPath, fullPage: shouldCaptureFullPage(vp) });

        await importPage.goto(`${baseUrl}/#event-capture`, { waitUntil: 'domcontentloaded' });
        await importPage.waitForSelector('#boardSelect');
        await importPage.waitForTimeout(500);

        const captureImportPath = proofPath(`event-capture-imported-board-${vp.name}.png`);
        await importPage.screenshot({ path: captureImportPath, fullPage: shouldCaptureFullPage(vp) });

        await importContext.close();
    }
}

async function captureCompoundChordSnapshots(browser, baseUrl, results) {
    for (const vp of VIEWPORTS) {
        const chordContext = await browser.newContext({
            viewport: { width: vp.width, height: vp.height },
            deviceScaleFactor: CLI_OPTIONS.scale
        });
        const chordPage = await chordContext.newPage();

        await chordPage.goto(`${baseUrl}/#event-capture?mock=active`, { waitUntil: 'domcontentloaded' });
        await chordPage.waitForSelector('#coding-buttons-container button');

        await chordPage.waitForSelector('#pauseResumeButton');
        const pauseText = await chordPage.$eval('#pauseResumeButton', el => el.textContent);
        if (pauseText.includes('Resume') || pauseText.includes('Start Clock')) {
            await chordPage.click('#pauseResumeButton');
            await chordPage.waitForTimeout(200);
        }

        await chordPage.evaluate(() => {
            document.querySelectorAll('[role="status"], .toast, #notification-container, .notification').forEach(el => el.remove());
        });

        const ceBtn = await chordPage.waitForSelector('.event-button[data-event*="CE"], .event-button[data-base-event="CE"]');
        await ceBtn.click();
        await chordPage.waitForSelector('#chordThumbDock:not(.hidden)', { timeout: 5000 });
        await chordPage.waitForTimeout(200);

        const activeThumbPath = proofPath(`live-capture-chord-active-${vp.name}.png`);
        await chordPage.screenshot({ path: activeThumbPath, fullPage: false });

        const leftPill = await chordPage.waitForSelector('#chordPillsContainer [data-chord-key="1"]', { timeout: 3000 });
        await leftPill.click();
        await chordPage.waitForTimeout(300);

        const resolvedThumbPath = proofPath(`live-capture-chord-resolved-${vp.name}.png`);
        await chordPage.screenshot({ path: resolvedThumbPath, fullPage: false });

        await chordContext.close();
    }

    const videoChordCtx = await browser.newContext({
        viewport: { width: 1280, height: 800 },
        deviceScaleFactor: CLI_OPTIONS.scale
    });
    const videoChordPage = await videoChordCtx.newPage();
    await videoChordPage.goto(`${baseUrl}/timeline-video.html?game=sample-game&mode=tag`, { waitUntil: 'domcontentloaded' });
    await videoChordPage.waitForSelector('#quick-tags-container button');

    await videoChordPage.keyboard.press('3');
    await videoChordPage.waitForSelector('#video-chord-dock:not(.hidden)');
    await videoChordPage.waitForTimeout(200);

    const videoActiveChordPath = proofPath('video-coding-chord-active-desktop.png');
    await videoChordPage.screenshot({ path: videoActiveChordPath, fullPage: false });

    await videoChordPage.keyboard.press('1');
    await videoChordPage.waitForTimeout(300);

    const videoResolvedChordPath = proofPath('video-coding-chord-resolved-desktop.png');
    await videoChordPage.screenshot({ path: videoResolvedChordPath, fullPage: false });

    await videoChordCtx.close();
}

async function captureVideoAlignmentSnapshots(browser, baseUrl, results) {
    for (const vp of VIEWPORTS) {
        const alignCtx = await browser.newContext({
            viewport: { width: vp.width, height: vp.height },
            deviceScaleFactor: CLI_OPTIONS.scale
        });
        const alignPage = await alignCtx.newPage();
        await alignPage.goto(`${baseUrl}/timeline-video.html?game=sample-game&mock=sample`, { waitUntil: 'domcontentloaded' });
        await alignPage.waitForSelector('#timeline-events .timeline-event');
        await alignPage.waitForTimeout(300);

        const cleanLogPath = proofPath(`timeline-events-clean-${vp.name}.png`);
        await alignPage.screenshot({ path: cleanLogPath, fullPage: false });
        results.push({
            name: 'timeline-events-clean',
            viewport: vp.name,
            size: `${vp.width}x${vp.height}`,
            file: `timeline-events-clean-${vp.name}.png`,
            bytes: fs.statSync(cleanLogPath).size
        });

        const moreBtn = await alignPage.$('.timeline-event-more-btn');
        if (moreBtn) {
            await moreBtn.click();
            await alignPage.waitForSelector('.timeline-event-more-menu:not(.hidden)');
            await alignPage.waitForTimeout(200);

            const moreMenuPath = proofPath(`timeline-event-more-menu-${vp.name}.png`);
            await alignPage.screenshot({ path: moreMenuPath, fullPage: false });
            results.push({
                name: 'timeline-event-more-menu',
                viewport: vp.name,
                size: `${vp.width}x${vp.height}`,
                file: `timeline-event-more-menu-${vp.name}.png`,
                bytes: fs.statSync(moreMenuPath).size
            });
        }

        await alignPage.evaluate(() => {
            const video = document.getElementById('video-player');
            if (video) {
                video.src = 'http://localhost/sample-video.mp4';
                Object.defineProperty(video, 'readyState', { value: 4, configurable: true });
                Object.defineProperty(video, 'currentTime', { value: 242, configurable: true });
                video.dispatchEvent(new Event('loadeddata'));
            }
        });
        await alignPage.waitForTimeout(200);

        const alignBtn = await alignPage.$('#align-video-btn:not(.hidden)');
        if (alignBtn) {
            await alignBtn.click();
            await alignPage.waitForSelector('#align-video-modal:not(.hidden)');
            await alignPage.waitForTimeout(200);

            const modalPath = proofPath(`align-video-modal-${vp.name}.png`);
            await alignPage.screenshot({ path: modalPath, fullPage: false });
            results.push({
                name: 'align-video-modal',
                viewport: vp.name,
                size: `${vp.width}x${vp.height}`,
                file: `align-video-modal-${vp.name}.png`,
                bytes: fs.statSync(modalPath).size
            });
        }

        await alignCtx.close();
    }
}

async function capturePresentationSnapshots(browser, baseUrl, results) {
    for (const vp of VIEWPORTS) {
        const presCtx = await browser.newContext({
            viewport: { width: vp.width, height: vp.height },
            deviceScaleFactor: CLI_OPTIONS.scale
        });
        const presPage = await presCtx.newPage();
        await presPage.goto(`${baseUrl}/timeline-video.html?game=sample-game&mock=sample`, { waitUntil: 'domcontentloaded' });
        await presPage.waitForSelector('#presentation-mode');
        await presPage.waitForSelector('#timeline-events');

        await presPage.click('#presentation-mode');
        await presPage.waitForSelector('#playlist-controls:not(.hidden)');
        await presPage.waitForTimeout(300);

        const presPath = proofPath(`presentation-mode-active-${vp.name}.png`);
        await presPage.screenshot({ path: presPath, fullPage: false });
        results.push({
            name: 'presentation-mode-active',
            viewport: vp.name,
            size: `${vp.width}x${vp.height}`,
            file: `presentation-mode-active-${vp.name}.png`,
            bytes: fs.statSync(presPath).size
        });

        await presCtx.close();
    }
}

async function capturePlaylistSnapshots(browser, baseUrl, results) {
    for (const vp of VIEWPORTS) {
        const plCtx = await browser.newContext({
            viewport: { width: vp.width, height: vp.height },
            deviceScaleFactor: CLI_OPTIONS.scale
        });
        const plPage = await plCtx.newPage();
        await plPage.goto(`${baseUrl}/timeline-video.html?game=sample-game&mock=sample`, { waitUntil: 'domcontentloaded' });
        await plPage.waitForSelector('#timeline-events .timeline-event');

        // Step 1: Open YouTube-style Save to Playlist popover on first event & create "NSW Press"
        await plPage.click('.timeline-event .favorite-toggle');
        await plPage.waitForSelector('.playlist-popover:not(.hidden)');
        await plPage.click('.playlist-popover .playlist-popover-footer button');
        await plPage.fill('.playlist-popover .playlist-popover-footer input', 'NSW Press');
        await plPage.click('.playlist-popover .playlist-popover-footer button[type="submit"]');
        await plPage.waitForTimeout(250);

        const popoverPath = proofPath(`playlist-save-popover-${vp.name}.png`);
        await plPage.screenshot({ path: popoverPath, fullPage: false });
        results.push({
            name: 'playlist-save-popover',
            viewport: vp.name,
            size: `${vp.width}x${vp.height}`,
            file: `playlist-save-popover-${vp.name}.png`,
            bytes: fs.statSync(popoverPath).size
        });

        // Step 2: Open Playlists dropdown and select "NSW Press"
        await plPage.click('#show-favorites');
        await plPage.waitForSelector('#playlists-dropdown-menu:not(.hidden)');
        const nswItem = await plPage.$('#playlists-dropdown-menu .playlist-dropdown-item:has-text("NSW Press")');
        if (nswItem) {
            await nswItem.click();
        }
        await plPage.waitForTimeout(250);

        const filteredPath = proofPath(`playlist-dropdown-filtered-${vp.name}.png`);
        await plPage.screenshot({ path: filteredPath, fullPage: false });
        results.push({
            name: 'playlist-dropdown-filtered',
            viewport: vp.name,
            size: `${vp.width}x${vp.height}`,
            file: `playlist-dropdown-filtered-${vp.name}.png`,
            bytes: fs.statSync(filteredPath).size
        });

        await plCtx.close();
    }
}

async function captureSequenceSpikeSnapshots(browser, baseUrl, results) {
    for (const vp of VIEWPORTS) {
        const context = await browser.newContext({
            viewport: { width: vp.width, height: vp.height },
            deviceScaleFactor: CLI_OPTIONS.scale
        });
        const page = await context.newPage();
        await page.goto(`${baseUrl}/spike/sequences/`, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('#export-sequences-btn', { timeout: 10000 });
        await page.waitForTimeout(300);

        const reportPath = proofPath(`sequence-spike-sample-${vp.name}.png`);
        await page.screenshot({ path: reportPath, fullPage: shouldCaptureFullPage(vp) });
        results.push({
            name: 'sequence-spike-sample',
            viewport: vp.name,
            size: `${vp.width}x${vp.height}`,
            file: `sequence-spike-sample-${vp.name}.png`,
            bytes: fs.statSync(reportPath).size
        });

        const shownPath = proofPath(`sequence-spike-export-shown-${vp.name}.png`);
        await page.screenshot({ path: shownPath, fullPage: shouldCaptureFullPage(vp) });
        results.push({
            name: 'sequence-spike-export-shown',
            viewport: vp.name,
            size: `${vp.width}x${vp.height}`,
            file: `sequence-spike-export-shown-${vp.name}.png`,
            bytes: fs.statSync(shownPath).size
        });

        await page.click('#toggle-select-mode');
        await page.waitForSelector('.sequence-export-toggle');
        await page.click('.sequence-export-toggle');
        await page.waitForFunction(() => {
            const button = document.getElementById('export-sequences-btn');
            return button && button.textContent.includes('Export Selected (1)');
        });

        const selectedPath = proofPath(`sequence-spike-export-selected-${vp.name}.png`);
        await page.screenshot({ path: selectedPath, fullPage: shouldCaptureFullPage(vp) });
        results.push({
            name: 'sequence-spike-export-selected',
            viewport: vp.name,
            size: `${vp.width}x${vp.height}`,
            file: `sequence-spike-export-selected-${vp.name}.png`,
            bytes: fs.statSync(selectedPath).size
        });

        await context.close();
    }
}

async function captureSequenceSavedGameSnapshots(browser, baseUrl, results) {
    const quietGame = {
        id: 'quiet-game',
        name: 'Quiet match',
        events: [{ id: '1', event: 'BS1', isTeam1: true, timeMs: 1000 }]
    };

    for (const vp of VIEWPORTS) {
        const savedContext = await browser.newContext({
            viewport: { width: vp.width, height: vp.height },
            deviceScaleFactor: CLI_OPTIONS.scale
        });
        const savedPage = await savedContext.newPage();
        await savedPage.goto(`${baseUrl}/#saved-games?mock=sample`, { waitUntil: 'domcontentloaded' });
        await savedPage.waitForSelector('#savedGamesList .saved-game-card');
        await savedPage.goto(`${baseUrl}/spike/sequences/?game=sample-game`, { waitUntil: 'domcontentloaded' });
        await savedPage.waitForFunction(() => {
            const badge = document.getElementById('current-match-badge');
            return badge && badge.textContent.includes('FIRE');
        });
        const savedPath = proofPath(`sequence-spike-saved-game-${vp.name}.png`);
        await savedPage.screenshot({ path: savedPath, fullPage: shouldCaptureFullPage(vp) });
        results.push({
            name: 'sequence-spike-saved-game',
            viewport: vp.name,
            size: `${vp.width}x${vp.height}`,
            file: `sequence-spike-saved-game-${vp.name}.png`,
            bytes: fs.statSync(savedPath).size
        });
        await savedContext.close();

        const quietContext = await browser.newContext({
            viewport: { width: vp.width, height: vp.height },
            deviceScaleFactor: CLI_OPTIONS.scale
        });
        const quietPage = await quietContext.newPage();
        await quietPage.addInitScript(game => {
            localStorage.setItem('fieldHockeyGames_v1', JSON.stringify([game]));
        }, quietGame);
        await quietPage.goto(`${baseUrl}/spike/sequences/?game=quiet-game`, { waitUntil: 'domcontentloaded' });
        await quietPage.waitForFunction(() => {
            const badge = document.getElementById('current-match-badge');
            return badge && badge.textContent === 'Quiet match';
        });
        const quietPath = proofPath(`sequence-spike-no-entries-${vp.name}.png`);
        await quietPage.screenshot({ path: quietPath, fullPage: shouldCaptureFullPage(vp) });
        results.push({
            name: 'sequence-spike-no-entries',
            viewport: vp.name,
            size: `${vp.width}x${vp.height}`,
            file: `sequence-spike-no-entries-${vp.name}.png`,
            bytes: fs.statSync(quietPath).size
        });
        await quietContext.close();
    }
}

async function captureNavMenuSnapshot(browser, baseUrl, results, { name, urlPath, waitForSelector }) {
    const vp = VIEWPORTS.find(viewport => viewport.name === 'mobile');
    const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: CLI_OPTIONS.scale
    });
    const page = await context.newPage();
    await page.goto(`${baseUrl}${urlPath}`, { waitUntil: 'domcontentloaded' });
    if (waitForSelector) {
        try {
            await page.waitForSelector(waitForSelector, { timeout: 10000 });
        } catch {
            // The menu proof still records whatever chrome loaded.
        }
    }
    await page.click('#mobileMenuButton');
    await page.waitForSelector('#mainMenu:not(.hidden) #navConfig');
    await page.waitForTimeout(250);

    const fileName = `${name}-${vp.name}.png`;
    const filePath = proofPath(fileName);
    await page.screenshot({ path: filePath, fullPage: false });
    results.push({
        name,
        viewport: vp.name,
        size: `${vp.width}x${vp.height}`,
        file: fileName,
        bytes: fs.statSync(filePath).size
    });
    await context.close();
}

async function captureNavMenuSnapshots(browser, baseUrl, results) {
    await captureNavMenuSnapshot(browser, baseUrl, results, {
        name: 'saved-games-nav-menu',
        urlPath: '/#saved-games?mock=sample',
        waitForSelector: '#savedGamesList'
    });
    await captureNavMenuSnapshot(browser, baseUrl, results, {
        name: 'match-review-nav-menu',
        urlPath: '/timeline-video.html?game=sample-game&mock=sample',
        waitForSelector: '#timeline-events'
    });
    await captureNavMenuSnapshot(browser, baseUrl, results, {
        name: 'sequence-spike-nav-menu',
        urlPath: '/spike/sequences/',
        waitForSelector: '#sequence-video-card, .entry-row'
    });
}

async function captureDiffPreviewSnapshot(browser, baseUrl) {
    const diffContext = await browser.newContext({
        viewport: { width: 1280, height: 800 },
        deviceScaleFactor: CLI_OPTIONS.scale
    });
    const diffPage = await diffContext.newPage();
    const diffUrl = `${baseUrl}/dev/preview?state=adelaide-fire&mock=pc-counter`;
    await diffPage.goto(diffUrl, { waitUntil: 'networkidle' });

    try {
        await diffPage.waitForSelector('#coding-buttons-container button', { timeout: 5000 });
    } catch {
        // Continue if timeout happens
    }
    await diffPage.waitForTimeout(400);

    const gridElement = await diffPage.$('#coding-buttons-container');
    if (gridElement) {
        await gridElement.screenshot({ path: DIFF_PATH });
    } else {
        await diffPage.screenshot({ path: DIFF_PATH, fullPage: false });
    }
    const diffStats = fs.statSync(DIFF_PATH);
    console.log(`\n🎯 diff.png captured for Adelaide Fire Penalty Corner Counter: ${DIFF_PATH} (${diffStats.size} bytes)`);

    await diffContext.close();
}

async function captureSavedGamesWindowSnapshots(browser, baseUrl, results) {
    const seededGames = Array.from({ length: 20 }, (_, i) => ({
        id: `window-game-${i + 1}`,
        teams: `Fire vs Tigers ${i + 1}`,
        timestamp: new Date(2026, 9, 20 - i, 18, 0, 0).toISOString(),
        events: [{ id: `evt-${i + 1}`, code: 'A25E', timeMs: 60000, team: 1 }]
    }));

    for (const vp of VIEWPORTS) {
        const context = await browser.newContext({
            viewport: { width: vp.width, height: vp.height },
            deviceScaleFactor: CLI_OPTIONS.scale,
            storageState: {
                cookies: [],
                origins: [{
                    origin: baseUrl,
                    localStorage: [{ name: 'fieldHockeyGames_v1', value: JSON.stringify(seededGames) }]
                }]
            }
        });
        const page = await context.newPage();

        await page.goto(`${baseUrl}/#saved-games`, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('#savedGamesWindowToggleButton');
        await page.waitForFunction(() => document.querySelectorAll('#savedGamesList .saved-game-card').length === 15);

        const windowPath = proofPath(`saved-games-window-${vp.name}.png`);
        await page.screenshot({ path: windowPath, fullPage: shouldCaptureFullPage(vp) });
        results.push({
            name: 'saved-games-window',
            viewport: vp.name,
            size: `${vp.width}x${vp.height}`,
            file: `saved-games-window-${vp.name}.png`,
            bytes: fs.statSync(windowPath).size
        });

        await page.click('#savedGamesWindowToggleButton');
        await page.waitForFunction(() => document.querySelectorAll('#savedGamesList .saved-game-card').length === 20);

        const expandedPath = proofPath(`saved-games-expanded-${vp.name}.png`);
        await page.screenshot({ path: expandedPath, fullPage: shouldCaptureFullPage(vp) });
        results.push({
            name: 'saved-games-expanded',
            viewport: vp.name,
            size: `${vp.width}x${vp.height}`,
            file: `saved-games-expanded-${vp.name}.png`,
            bytes: fs.statSync(expandedPath).size
        });

        await context.close();
    }
}

function buildCoverageFormatFixtures() {
    const partialGame = {
        id: 'partial-match',
        teams: 'h1m 20261121 thunder v blaze',
        timestamp: '2026-11-21T07:00:00.000Z',
        teamColors: ['navy', 'orange'],
        events: [
            { id: 'p1', event: 'THUNDER BS2', timeMs: 10000 },
            { id: 'p2', event: 'THUNDER CE', timeMs: 25000 },
            { id: 'p3', event: 'THUNDER SHOT', timeMs: 32000 },
            { id: 'p4', event: 'BLAZE GOAL', timeMs: 60000 },
            { id: 'p5', event: 'Custom Press Trigger 1', timeMs: 70000 },
            { id: 'p6', event: 'Custom Press Trigger 2', timeMs: 80000 },
            { id: 'p7', event: 'Custom Outlet Shape', timeMs: 90000 },
            { id: 'p8', event: 'Custom Counter Setup', timeMs: 100000 }
        ]
    };
    const noisyExternalEvents = [
        ...Array.from({ length: 18 }, (_, i) => ({
            id: `e${i + 1}`,
            event: `TIGERS Attacking Transition ${i + 1}`,
            timeMs: (i + 1) * 5000
        })),
        { id: 'e19', event: 'TIGERS SHOT', timeMs: 95000 },
        { id: 'e20', event: 'FALCONS GOAL', timeMs: 100000 }
    ];
    const seededGames = [
        partialGame,
        { id: 'external-noisy', teams: 'Tigers vs Falcons', timestamp: '2026-10-12T04:30:00.000Z', events: noisyExternalEvents },
        {
            id: 'full-zones-ready',
            teams: 'h1m 20261121 fire v hcm converted',
            timestamp: '2026-11-21T07:30:00.000Z',
            teamColors: ['red', 'navy'],
            events: [
                { id: 'z1', event: 'FIRE BS2', timeMs: 10000 },
                { id: 'z2', event: 'FIRE BW3', timeMs: 20000 },
                { id: 'z3', event: 'FIRE CE', timeMs: 30000 }
            ]
        },
        {
            id: 'basic-tags-ready',
            teams: 'h1w 20261121 fire v hcm',
            timestamp: '2026-11-21T05:30:00.000Z',
            teamColors: ['red', 'navy'],
            events: [
                { id: 'b1', event: 'FIRE A25E', timeMs: 10000 },
                { id: 'b2', event: 'HCM SHOT', timeMs: 20000 }
            ]
        }
    ];
    return { partialGame, seededGames };
}

async function recordViewportShot(page, name, vp, results) {
    const file = `${name}-${vp.name}.png`;
    const filePath = proofPath(file);
    await page.screenshot({ path: filePath, fullPage: shouldCaptureFullPage(vp) });
    results.push({ name, viewport: vp.name, size: `${vp.width}x${vp.height}`, file, bytes: fs.statSync(filePath).size });
}

async function captureCoverageFormatSnapshots(browser, baseUrl, results) {
    const { partialGame, seededGames } = buildCoverageFormatFixtures();
    const { parseMatchReportData, generateMatchReportHtml } = await import('../src/utils/matchReportGenerator.js');
    const reportHtml = generateMatchReportHtml(
        parseMatchReportData({ events: partialGame.events, title: 'Thunder vs Blaze' })
    );

    for (const vp of VIEWPORTS) {
        const context = await browser.newContext({
            viewport: { width: vp.width, height: vp.height },
            deviceScaleFactor: CLI_OPTIONS.scale
        });
        const page = await context.newPage();
        await page.addInitScript(games => {
            localStorage.setItem('fieldHockeyGames_v1', JSON.stringify(games));
        }, seededGames);

        await page.goto(`${baseUrl}/#saved-games`, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('#savedGamesList .saved-game-card');
        await page.click('#savedGamesList .saved-game-card:first-child .saved-game-info-btn');
        await page.waitForSelector('#savedGamesList .saved-game-card:first-child .saved-game-mapping-popover:not(.hidden)');
        await recordViewportShot(page, 'saved-games-card-states', vp, results);

        await page.click('#savedGamesList .saved-game-card:first-child .saved-game-autoconvert-btn');
        await page.waitForSelector('#savedGamesList .saved-game-card:first-child .saved-game-convert-confirm-btn');
        await recordViewportShot(page, 'saved-games-convert-confirm', vp, results);

        await page.goto(`${baseUrl}/spike/sequences/?game=partial-match`, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('#partial-mapping-banner:not(.hidden)');
        await recordViewportShot(page, 'sequences-partially-mapped', vp, results);

        const reportPage = await context.newPage();
        await reportPage.setContent(reportHtml, { waitUntil: 'domcontentloaded' });
        await reportPage.waitForSelector('#partial-mapping-banner');
        await recordViewportShot(reportPage, 'match-report-partially-mapped', vp, results);

        await context.close();
    }
}

const SNAPSHOT_SUITES = [
    { key: 'saved-games-window', tags: ['saved-games', 'saved-games-expanded'], run: captureSavedGamesWindowSnapshots },
    { key: 'partially-mapped', tags: ['saved-games', 'sequences', 'partially-mapped', 'match-report'], run: captureCoverageFormatSnapshots },
    { key: 'team-setup', tags: ['team-setup', 'event-capture-team-setup'], run: captureTeamSetupSnapshots },
    { key: 'dropdown', tags: ['dropdown', 'create-match-dropdown'], run: captureDropdownSnapshots },
    { key: 'cloud-sync', tags: ['cloud-sync'], run: captureCloudSyncSnapshots },
    { key: 'continue-coding', tags: ['continue-coding'], run: captureContinueCodingSnapshots },
    { key: 'append-xml', tags: ['append-xml'], run: captureAppendXmlSnapshots },
    { key: 'video-coding', tags: ['video-coding-interaction', 'video-coding-split', 'video-coding-tagging'], run: captureVideoCodingInteractionSnapshots },
    { key: 'video-new-match', tags: ['video-new-match'], run: snapshotNewVideoTeamDialog },
    { key: 'video-zone', tags: ['video-zone', 'zone-suffix'], run: captureZoneSuffixSnapshots },
    { key: 'video-url', tags: ['video-url', 'attach-video'], run: captureVideoUrlAttachmentSnapshots },
    { key: 'sweep', tags: ['sweep', 'label-sweep'], run: captureLabelSweepSnapshots },
    { key: 'help-jump', tags: ['help-jump', 'help-direct-anchor'], run: captureHelpJumpSnapshots },
    { key: 'board-import', tags: ['board-import', 'imported-board'], run: captureBoardImportSnapshots },
    { key: 'chord', tags: ['chord', 'compound-chord'], run: captureCompoundChordSnapshots },
    { key: 'alignment', tags: ['alignment', 'align-video', 'timeline-event-more'], run: captureVideoAlignmentSnapshots },
    { key: 'presentation', tags: ['presentation'], run: capturePresentationSnapshots },
    { key: 'playlist', tags: ['playlist'], run: capturePlaylistSnapshots },
    { key: 'sequence-spike', tags: ['sequence-spike', 'sequences'], run: captureSequenceSpikeSnapshots },
    { key: 'sequence-saved', tags: ['sequence-saved', 'sequences'], run: captureSequenceSavedGameSnapshots },
    { key: 'nav-menu', tags: ['nav-menu'], run: captureNavMenuSnapshots },
    { key: 'diff', tags: ['diff'], optInOnly: true, run: (browser, baseUrl) => captureDiffPreviewSnapshot(browser, baseUrl) }
];

function matchesAnyToken(candidates, filters) {
    return filters.some(token => candidates.some(candidate => candidate.toLowerCase().includes(token)));
}

function resolveSnapshotPlan(filters) {
    if (filters.length === 0) {
        return {
            screens: DEFAULT_SCREENS,
            suites: SNAPSHOT_SUITES.filter(suite => !suite.optInOnly)
        };
    }
    const includeAllStandard = filters.includes('standard');
    const screens = includeAllStandard
        ? DEFAULT_SCREENS
        : DEFAULT_SCREENS.filter(screen => matchesAnyToken([screen.name, screen.path], filters));
    const suites = SNAPSHOT_SUITES.filter(suite => matchesAnyToken([suite.key, ...suite.tags], filters));
    return { screens, suites };
}

function printAvailableSuites() {
    console.log('Standard screens (--filter <name>):');
    for (const screen of DEFAULT_SCREENS) {
        console.log(`  - ${screen.name} (${screen.path})`);
    }
    console.log('\nInteractive suites (--filter <key>):');
    for (const suite of SNAPSHOT_SUITES) {
        const suffix = suite.optInOnly ? ' [opt-in only]' : '';
        console.log(`  - ${suite.key}${suffix} (tags: ${suite.tags.join(', ')})`);
    }
}

async function runTasksWithConcurrency(tasks, concurrency) {
    let nextIndex = 0;
    const workerCount = Math.min(concurrency, tasks.length);
    const workers = Array.from({ length: workerCount }, async () => {
        while (nextIndex < tasks.length) {
            const current = nextIndex++;
            await tasks[current]();
        }
    });
    await Promise.all(workers);
}

function pruneStalePngs(keepSet) {
    const pngEntries = fs.readdirSync(OUTPUT_DIR).filter(entry => entry.endsWith('.png'));
    const toRemove = pngEntries.filter(entry => !keepSet.has(entry));
    for (const entry of toRemove) {
        fs.unlinkSync(path.join(OUTPUT_DIR, entry));
    }
    return toRemove.length;
}

function ensureOutputDir() {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
    if (CLI_OPTIONS.clean) {
        pruneStalePngs(new Set());
    }
}

function logSnapshotSummary(results, startedAtMs, prunedCount) {
    const elapsedSec = ((Date.now() - startedAtMs) / 1000).toFixed(1);
    const files = [...GENERATED_PNGS].sort();
    console.log(`\n📸 Visual Snapshots Generated (${files.length} PNGs in ${elapsedSec}s, scale=${CLI_OPTIONS.scale}x):\n`);
    if (results.length > 0) console.table(results);
    console.log('Generated files in .visual-proof/:');
    for (const file of files) console.log(`  .visual-proof/${file}`);
    if (prunedCount > 0) console.log(`\n🧹 Pruned ${prunedCount} stale PNG(s) from .visual-proof/`);
    console.log(`\nArtifacts saved in: ${OUTPUT_DIR}\n`);
}

function requireValidPlan(filters) {
    const plan = resolveSnapshotPlan(filters);
    if (plan.screens.length > 0 || plan.suites.length > 0) return plan;
    console.error(`[visual-snapshot] No screens or suites matched --filter "${filters.join(',')}".`);
    printAvailableSuites();
    process.exit(1);
}

async function executeSnapshotPlan(plan) {
    const startedAtMs = Date.now();
    ensureOutputDir();

    const server = createStaticServer(SRC_DIR);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    console.log(`[visual-snapshot] Local dev server running at ${baseUrl}`);

    const browser = await chromium.launch({ headless: true });
    const results = [];
    try {
        const tasks = [
            ...plan.screens.map(screen => () => captureStandardScreens(browser, baseUrl, results, [screen])),
            ...plan.suites.map(suite => () => suite.run(browser, baseUrl, results))
        ];
        await runTasksWithConcurrency(tasks, CLI_OPTIONS.concurrency);
        const prunedCount = CLI_OPTIONS.filters.length === 0 ? pruneStalePngs(GENERATED_PNGS) : 0;
        logSnapshotSummary(results, startedAtMs, prunedCount);
    } finally {
        await browser.close();
        await new Promise((resolve) => server.close(resolve));
    }
}

async function runSnapshots() {
    if (CLI_OPTIONS.listOnly) {
        printAvailableSuites();
        return;
    }
    await executeSnapshotPlan(requireValidPlan(CLI_OPTIONS.filters));
}

runSnapshots().catch((err) => {
    console.error('Error running visual snapshots:', err);
    process.exit(1);
});
