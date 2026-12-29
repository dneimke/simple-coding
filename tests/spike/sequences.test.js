/**
 * @jest-environment jsdom
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { buildSequences } from '../../src/spike/sequences/engine.js';
import { analyseGameText, gameLabel, readSavedGames } from '../../src/spike/sequences/games.js';
import { mountSequenceSpike } from '../../src/spike/sequences/page.js';
import { renderReport } from '../../src/spike/sequences/render.js';
import { formatReport } from '../../src/spike/sequences/report.js';

const fixtureText = readFileSync(path.join(process.cwd(), 'src/spike/sequences/fixture.json'), 'utf8');

describe('sequence spike', () => {
    test('classifies A25E and CE entries as Counter or Build-Up and leaves coded events unchanged', () => {
        const analysed = analyseGameText(fixtureText);
        expect(analysed.mutated).toBe(false);
        expect(analysed.game.name).toBe('Circle entry fixture');
        expect(analysed.result.stats.circleEntries).toEqual({
            total: 8,
            counter: 2,
            buildUp: 6
        });
        expect(analysed.result.stats.a25Entries).toEqual({
            total: 1,
            counter: 0,
            buildUp: 1
        });

        const report = document.createElement('div');
        renderReport(report, analysed.game, analysed.result, { mutated: false });
        expect(report.textContent).toContain('CE 7–1');
        expect(report.textContent).toContain('A25E 1–0');
        expect(report.textContent).toContain('Circle Entries (8)');
        expect(report.textContent).toContain('25m Entries (1)');
        expect(report.textContent).not.toContain('D-Penetration');
        expect(report.textContent).not.toContain('Attack Origins');
        expect(report.textContent).not.toContain('Feedback Batch');
        // Active Sequence Strip displays the first entry's chain and reason
        const activeStrip = report.querySelector('#active-sequence-strip');
        expect(activeStrip).not.toBeNull();
        expect(activeStrip.textContent).toContain('01:00 BW1');
        expect(report.textContent).not.toContain('GREEN');
        expect(report.textContent).not.toContain('BW3');

        const markdown = formatReport(analysed.game, analysed.result, { mutated: false });
        expect(markdown).toContain('Attacking entries — Circle entry fixture');
        expect(markdown).toContain('| Circle entries (CE) | 8 | 2 | 6 |');
        expect(markdown).toContain('| 25m entries (A25E) | 1 | 0 | 1 |');
    });

    test('resolves team names from object teams and isTeam1 flags', () => {
        const result = buildSequences(
            [
                { id: '1', event: 'BW1', isTeam1: true, timeMs: 1000 },
                { id: '2', event: 'CE', isTeam1: true, timeMs: 5000 },
                { id: '3', event: 'A25E', isTeam1: false, timeMs: 25000 }
            ],
            { teams: [{ code: 'FIRE' }, { name: 'TIGERS' }] }
        );
        expect(result.entries[0].team).toBe('FIRE');
        expect(result.entries[0].originType).toBe('Counter');
        expect(result.entries[1].team).toBe('TIGERS');
        expect(result.entries[1].originType).toBe('Build-Up');
    });

    test('classifies chain starting from restart as Build-Up even with late intermediate BW tag', () => {
        const result = buildSequences(
            [
                { id: '1', event: 'BS4', isTeam1: true, timeMs: 1000 },
                { id: '2', event: 'A25E', isTeam1: true, timeMs: 20000 },
                { id: '3', event: 'BW4', isTeam1: true, timeMs: 27000 },
                { id: '4', event: 'CE', isTeam1: true, timeMs: 29000 }
            ],
            { teams: ['FIRE', 'PRIDE'] }
        );
        expect(result.entries).toHaveLength(1);
        expect(result.entries[0].originType).toBe('Build-Up');
        expect(result.entries[0].triggerCode).toBe('BS4');
        expect(result.entries[0].reason).toContain('after BS4');
    });

    test('reads saved matches and formats labels across team representations', () => {
        const storage = {
            getItem: () => JSON.stringify([
                { name: 'FIRE vs TIGERS', events: [{ event: 'FIRE CE', timeMs: 1000 }] },
                { name: 'Empty' },
                null
            ])
        };
        const games = readSavedGames(storage);
        expect(games).toHaveLength(1);
        expect(gameLabel(games[0])).toBe('FIRE vs TIGERS');
        expect(gameLabel({ name: 'h1m 20261031 fire v pride' })).toBe('fire vs pride');
        expect(gameLabel({ teams: 'PRIDE vs THUNDER' })).toBe('PRIDE vs THUNDER');
        expect(gameLabel({ teams: [{ code: 'FIRE' }, { name: 'TIGERS' }] })).toBe('FIRE vs TIGERS');
        expect(gameLabel({ teams: ['FIRE', 'TIGERS'] })).toBe('FIRE vs TIGERS');
        expect(gameLabel(null)).toBe('Coded match');
        expect(gameLabel({})).toBe('Coded match');
        expect(readSavedGames({ getItem: () => 'not-json' })).toEqual([]);
    });

    test('runs a saved match and the sample from the page and filters rows', async () => {
        document.body.innerHTML = `
            <details id="match-selector-details" open>
                <summary><span id="match-selector-title"></span></summary>
                <div id="saved-games"></div>
                <p id="status"></p>
                <button type="button" id="upload-button"></button>
                <button type="button" id="sample-button"></button>
                <input id="file-input">
            </details>
            <div id="report"></div>
        `;
        const storage = {
            getItem: () => JSON.stringify([
                { name: 'Saved final', events: [{ id: '1', event: 'FIRE CE', timeMs: 4000 }] }
            ])
        };

        mountSequenceSpike(document, {
            storage,
            fetchSample: () => Promise.resolve(fixtureText)
        });

        const savedButton = document.querySelector('#saved-games button');
        expect(savedButton.textContent).toContain('Saved final');
        savedButton.click();
        expect(document.getElementById('status').textContent).toBe('Saved final');
        expect(document.getElementById('report').textContent).toContain('Circle Entries (1)');

        document.getElementById('sample-button').click();
        await Promise.resolve();
        expect(document.getElementById('status').textContent).toBe('Sample match');
        expect(document.getElementById('report').textContent).toContain('Circle Entries (8)');

        // Test dropdown filter interaction
        const originSelect = document.getElementById('filter-origin');
        expect(originSelect).not.toBeNull();
        originSelect.value = 'Counter';
        originSelect.dispatchEvent(new Event('change'));
        expect(document.getElementById('report').textContent).toContain('2 / 9');

        // Test row click seeks video, marks active row, and updates Active Sequence Strip
        const rows = document.querySelectorAll('#report .entry-row');
        expect(rows).toHaveLength(2);
        rows[1].click();
        expect(document.querySelectorAll('#report .entry-row')[1].getAttribute('aria-current')).toBe('true');
        const activeStrip = document.getElementById('active-sequence-strip');
        expect(activeStrip.textContent).toContain('Starts');
        expect(activeStrip.textContent).not.toContain('(video');

        // Test Cloud URL toggle & loading
        const toggleUrlBtn = document.getElementById('btn-toggle-url');
        expect(toggleUrlBtn).not.toBeNull();
        toggleUrlBtn.click();
        const urlBar = document.getElementById('video-url-bar');
        expect(urlBar.classList.contains('hidden')).toBe(false);

        const urlInput = document.getElementById('video-url-input');
        urlInput.value = 'https://example.com/matches/test-match.mp4';
        document.getElementById('btn-load-url').click();

        const videoEl = document.querySelector('#report video');
        expect(videoEl.src).toBe('https://example.com/matches/test-match.mp4');
        expect(document.getElementById('video-filename').textContent).toContain('test-match.mp4');

        // Once video is loaded, 1-tap sources remain available and detach button is displayed
        expect(document.getElementById('btn-attach-file')).not.toBeNull();
        expect(document.getElementById('btn-toggle-url')).not.toBeNull();
        const clearBtn = document.getElementById('btn-clear-video');
        expect(clearBtn).not.toBeNull();
        expect(clearBtn.classList.contains('hidden')).toBe(false);
        expect(urlBar.classList.contains('hidden')).toBe(true);

        // Detaching video resets filename and hides clear button
        clearBtn.click();
        expect(document.getElementById('video-filename').textContent).toBe('No video attached');
        expect(clearBtn.classList.contains('hidden')).toBe(true);

        // Verifying Disk file input does not open the Cloud URL bar
        const originalCreateObjectURL = window.URL?.createObjectURL;
        window.URL.createObjectURL = jest.fn(() => 'blob:mock-video-url');
        try {
            const fileInput = document.getElementById('video-file-input');
            const mockFile = new File(['mock'], 'game-recording.mp4', { type: 'video/mp4' });
            Object.defineProperty(fileInput, 'files', { value: [mockFile] });
            fileInput.dispatchEvent(new Event('change'));

            expect(document.getElementById('video-filename').textContent).toBe('game-recording.mp4');
            expect(clearBtn.classList.contains('hidden')).toBe(false);
            expect(urlBar.classList.contains('hidden')).toBe(true);
        } finally {
            window.URL.createObjectURL = originalCreateObjectURL;
        }
    });

    test('auto-loads sample match on visit and wires matches popover modal', async () => {
        document.body.innerHTML = `
            <header>
                <span id="current-match-badge"></span>
                <button type="button" id="matches-button">Matches</button>
            </header>
            <div id="report"></div>
            <div id="matches-modal" class="hidden">
                <button type="button" id="close-matches-modal"></button>
                <button type="button" id="sample-button"></button>
                <div id="saved-games"></div>
                <button type="button" id="upload-button"></button>
                <input id="file-input">
                <p id="status"></p>
            </div>
        `;

        mountSequenceSpike(document, {
            storage: { getItem: () => '[]' },
            fetchSample: () => Promise.resolve(fixtureText)
        });

        await Promise.resolve();
        await Promise.resolve();

        expect(document.getElementById('current-match-badge').textContent).toBe('Sample match');
        expect(document.getElementById('report').textContent).toContain('Circle Entries (8)');

        // Modal open & close
        const modal = document.getElementById('matches-modal');
        const openBtn = document.getElementById('matches-button');
        const closeBtn = document.getElementById('close-matches-modal');

        expect(modal.classList.contains('hidden')).toBe(true);
        openBtn.click();
        expect(modal.classList.contains('hidden')).toBe(false);
        closeBtn.click();
        expect(modal.classList.contains('hidden')).toBe(true);
    });

    test('loads the saved match for a game id and does not open the sample', () => {
        document.body.innerHTML = `
            <span id="current-match-badge">Sample match</span>
            <div id="report"></div>
            <div id="matches-modal" class="hidden"><p id="status"></p></div>
        `;
        const fetchSample = jest.fn(() => Promise.resolve(fixtureText));
        const saved = {
            id: 'fire-game',
            name: 'FIRE vs TIGERS',
            teams: ['FIRE', 'TIGERS'],
            videoUrl: 'https://example.com/matches/fire.mp4',
            events: [
                { id: '1', event: 'BW1', isTeam1: true, timeMs: 1000 },
                { id: '2', event: 'CE', isTeam1: true, timeMs: 5000 }
            ]
        };

        mountSequenceSpike(document, {
            storage: {
                getItem: () => JSON.stringify([saved]),
                setItem: () => {}
            },
            fetchSample,
            gameId: 'fire-game'
        });

        expect(fetchSample).not.toHaveBeenCalled();
        expect(document.getElementById('current-match-badge').textContent).toBe('FIRE vs TIGERS');
        expect(document.getElementById('report').textContent).toContain('Circle Entries (1)');
        expect(document.getElementById('report').textContent).toContain('cloud: fire.mp4');
        expect(document.getElementById('matches-modal').classList.contains('hidden')).toBe(true);
    });

    test('keeps a match with no attacking entries and does not substitute the sample', () => {
        document.body.innerHTML = `
            <span id="current-match-badge">Sample match</span>
            <div id="report"></div>
            <p id="status"></p>
        `;
        const fetchSample = jest.fn(() => Promise.resolve(fixtureText));

        mountSequenceSpike(document, {
            storage: {
                getItem: () => JSON.stringify([{
                    id: 'quiet-game',
                    name: 'Quiet match',
                    events: [{ id: '1', event: 'BS1', isTeam1: true, timeMs: 1000 }]
                }])
            },
            fetchSample,
            gameId: 'quiet-game'
        });

        expect(fetchSample).not.toHaveBeenCalled();
        expect(document.getElementById('current-match-badge').textContent).toBe('Quiet match');
        expect(document.getElementById('report').textContent).toContain('Circle Entries (0)');
        expect(document.getElementById('report').textContent).toContain('25m Entries (0)');
        expect(document.getElementById('report').textContent).toContain('No attacking entries');
        expect(document.getElementById('report').textContent).toContain('This match has no circle or 25m entries.');
        expect(document.getElementById('report').textContent).not.toContain('Circle Entries (8)');
    });

    test('an unknown match id explains that it is not saved and does not load the sample', () => {
        document.body.innerHTML = `
            <span id="current-match-badge">Sample match</span>
            <div id="report"></div>
            <div id="matches-modal" class="hidden"><p id="status"></p></div>
        `;
        const fetchSample = jest.fn(() => Promise.resolve(fixtureText));

        mountSequenceSpike(document, {
            storage: { getItem: () => '[]' },
            fetchSample,
            gameId: 'missing-game'
        });

        expect(fetchSample).not.toHaveBeenCalled();
        expect(document.getElementById('status').textContent).toBe('That match is not saved in this browser.');
        expect(document.getElementById('current-match-badge').textContent).toBe('');
        expect(document.getElementById('matches-modal').classList.contains('hidden')).toBe(false);
        expect(document.getElementById('report').textContent).not.toContain('Circle Entries (8)');
    });

    test('opens the trial nav menu and ignores a page that has no nav', () => {
        document.body.innerHTML = '<div id="report"></div><p id="status"></p>';
        expect(() => mountSequenceSpike(document, {
            storage: { getItem: () => '[]' },
            fetchSample: () => new Promise(() => {}),
            autoLoad: false
        })).not.toThrow();

        document.body.innerHTML = `
            <button type="button" id="mobileMenuButton"></button>
            <div id="mainMenu" class="hidden"></div>
            <div id="report"></div>
            <p id="status"></p>
        `;
        mountSequenceSpike(document, {
            storage: { getItem: () => '[]' },
            fetchSample: () => new Promise(() => {}),
            autoLoad: false
        });

        const menu = document.getElementById('mainMenu');
        expect(menu.classList.contains('hidden')).toBe(true);
        document.getElementById('mobileMenuButton').click();
        expect(menu.classList.contains('hidden')).toBe(false);
        expect(document.getElementById('mobileMenuButton').getAttribute('aria-expanded')).toBe('true');
    });

    test('shows empty filter recovery and safely escapes untrusted team names', () => {
        const result = buildSequences(
            [
                { id: '1', event: 'BS1', isTeam1: true, timeMs: 1000 },
                { id: '2', event: 'CE', isTeam1: true, timeMs: 15000 }
            ],
            { teams: ['<img src=x onerror=alert(1)>', 'TIGERS'] }
        );
        const report = document.createElement('div');
        renderReport(report, { name: '<script>bad</script>', timeSource: 'match' }, result);

        // No raw HTML injection in rendered DOM
        expect(report.querySelector('img')).toBeNull();
        expect(report.querySelector('script')).toBeNull();
        expect(report.textContent).toContain('<img src=x onerror=alert(1)>');

        // Filtering to a non-matching origin shows empty state + Clear filters recovery
        const originSelect = report.querySelector('#filter-origin');
        originSelect.value = 'Counter';
        originSelect.dispatchEvent(new Event('change'));
        expect(report.textContent).toContain('No matching entries');

        const clearBtn = report.querySelector('#reset-filters');
        expect(clearBtn).not.toBeNull();
        clearBtn.click();
        expect(report.querySelectorAll('.entry-row')).toHaveLength(1);
    });

    test('renders and dismisses caveat banner for partially mapped match and hides it for ready match', () => {
        document.body.innerHTML = `
            <div id="partial-mapping-banner" class="partial-mapping-banner hidden" role="status"></div>
            <div id="saved-games"></div>
            <div id="report"></div>
            <p id="status"></p>
        `;
        const partialGame = {
            id: 'partial-1',
            name: 'Fire vs Tigers',
            events: [
                { id: '1', event: 'FIRE CE', timeMs: 1000 },
                { id: '2', event: 'FIRE SHOT', timeMs: 2000 },
                { id: '3', event: 'Custom Press 1', timeMs: 3000 },
                { id: '4', event: 'Custom Press 2', timeMs: 4000 }
            ]
        };
        const readyGame = {
            id: 'ready-1',
            name: 'Fire vs Pride',
            events: [
                { id: '1', event: 'FIRE BS2', timeMs: 1000 },
                { id: '2', event: 'FIRE CE', timeMs: 2000 }
            ]
        };
        const storage = {
            getItem: () => JSON.stringify([partialGame, readyGame])
        };

        mountSequenceSpike(document, {
            storage,
            gameId: 'partial-1',
            autoLoad: false
        });

        const banner = document.getElementById('partial-mapping-banner');
        expect(banner.classList.contains('hidden')).toBe(false);
        expect(banner.textContent).toContain("Based on 2 of 4 events — 2 custom labels weren't mapped.");

        const closeBtn = banner.querySelector('.partial-mapping-banner-close');
        expect(closeBtn).not.toBeNull();
        closeBtn.click();
        expect(banner.classList.contains('hidden')).toBe(true);

        // Switching to a ready game keeps the banner hidden
        const buttons = document.querySelectorAll('#saved-games button');
        buttons[1].click();
        expect(banner.classList.contains('hidden')).toBe(true);
    });
});
