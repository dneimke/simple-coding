/**
 * Tests for createGameCard component (positive, plain-English menu, and negative/XSS cases)
 */
import { createGameCard } from '../../../src/components/ui/card.js';

describe('createGameCard', () => {
    const baseHandlers = () => ({
        onSelect: jest.fn(),
        onMatchReport: jest.fn(),
        onContinueCoding: jest.fn(),
        onSequenceTrial: jest.fn(),
        onViewLog: jest.fn(),
        onAppendXml: jest.fn(),
        onRename: jest.fn(),
        onDelete: jest.fn()
    });

    test('renders Review and Key Sequences primary buttons and grouped overflow menu with Match report', () => {
        const card = createGameCard({
            game: {
                id: 'g-1',
                teams: 'Fire vs Tigers',
                timestamp: '2026-10-20T09:30:00.000Z',
                events: [{ event: 'GOAL', timeMs: 12000 }, { event: 'PC', timeMs: 24000 }]
            },
            index: 0,
            ...baseHandlers()
        });

        expect(card.querySelector('.saved-game-review')?.textContent).toContain('Review');
        expect(card.querySelector('.saved-game-sequences')?.textContent).toContain('Key Sequences');
        expect(card.querySelector('.saved-game-sequences .fa-flask')).toBeNull();
        expect(card.querySelector('.saved-game-report')).toBeNull();

        const menuItems = Array.from(card.querySelectorAll('.saved-game-menu-item')).map(el => el.textContent.trim());
        expect(menuItems).not.toContain('Sequence trial');
        expect(menuItems).toEqual([
            'Continue coding',
            'Match report',
            'View log',
            'Import events…',
            'Export events',
            'Edit match',
            'Delete'
        ]);
        expect(card.querySelectorAll('.saved-game-menu-divider')).toHaveLength(2);

        const metaText = card.querySelector('.saved-game-meta-row')?.textContent || '';
        expect(metaText).toContain('2 events');
    });

    test('renders untrusted HTML/script strings in team title as literal text (no XSS injection)', () => {
        const xssTitle = '<script>alert(1)</script><img src=x onerror=alert(2)>';
        const card = createGameCard({
            game: {
                id: 'g-xss',
                teams: xssTitle,
                timestamp: '2026-10-20T09:30:00.000Z',
                events: []
            },
            index: 0,
            ...baseHandlers()
        });

        expect(card.querySelector('script')).toBeNull();
        expect(card.querySelector('.saved-game-details img')).toBeNull();
        expect(card.querySelector('.saved-game-details h3')?.textContent).toBe(xssTitle);
    });

    test('renders split team-color emblem and filename subtitle when teamColors and fileName are provided', () => {
        const card = createGameCard({
            game: {
                id: 'g-colors',
                teams: 'FIRE vs TIGERS',
                teamColors: ['red', 'yellow'],
                metadata: { videoFileName: 'round-4-fire-tigers.mp4' },
                timestamp: '2026-10-20T09:30:00.000Z',
                events: [{ event: 'FIRE GOAL', timeMs: 12000 }]
            },
            index: 0,
            ...baseHandlers()
        });

        expect(card.querySelector('.fa-hockey-puck')).toBeNull();
        const swatches = card.querySelectorAll('.saved-game-team-swatch');
        expect(swatches).toHaveLength(2);
        expect(swatches[0].classList.contains('team-color-red')).toBe(true);
        expect(swatches[1].classList.contains('team-color-yellow')).toBe(true);
        expect(card.querySelector('.saved-game-subtitle')?.textContent).toBe('round-4-fire-tigers.mp4');
    });

    test('falls back to Matchlib stick emblem and omits subtitle when colors and filename are absent', () => {
        const card = createGameCard({
            game: {
                id: 'g-legacy',
                name: 'SYDNEY vs MELBOURNE',
                timestamp: '2026-10-20T09:30:00.000Z',
                events: []
            },
            index: 0,
            ...baseHandlers()
        });

        expect(card.querySelector('.saved-game-details h3')?.textContent).toBe('Sydney vs Melbourne');
        expect(card.querySelector('.saved-game-subtitle')).toBeNull();
        expect(card.querySelector('.saved-game-fallback-mark')?.textContent).toBe('SM');
        expect(card.querySelector('.fa-hockey-puck')).toBeNull();
    });

    test('derives title from teamCodes when teams and name are absent', () => {
        const card = createGameCard({
            game: {
                id: 'g-codes',
                teamCodes: ['NSW', 'VIC'],
                events: []
            },
            index: 2,
            ...baseHandlers()
        });

        expect(card.querySelector('.saved-game-details h3')?.textContent).toBe('NSW vs VIC');
    });

    test('escapes untrusted filename HTML and rejects invalid teamColors', () => {
        const xssFile = '<img src=x onerror=alert(1)>match.xml';
        const card = createGameCard({
            game: {
                id: 'g-sec',
                teams: 'A vs B',
                teamColors: ['red" onclick="alert(1)', 'unknown-color'],
                metadata: { xmlFileName: xssFile },
                timestamp: '2026-10-20T09:30:00.000Z',
                events: []
            },
            index: 0,
            ...baseHandlers()
        });

        expect(card.querySelector('.saved-game-details img')).toBeNull();
        expect(card.querySelector('.saved-game-subtitle')?.textContent).toBe(xssFile);
        expect(card.querySelectorAll('.saved-game-team-swatch')).toHaveLength(0);
        expect(card.querySelector('.saved-game-fallback-mark')).not.toBeNull();
    });

    test('handles missing events array and invalid timestamp gracefully without throwing', () => {
        const card = createGameCard({
            game: {
                id: 'g-bad',
                teams: 'Hawks vs Lions',
                timestamp: 'not-a-date',
                events: null
            },
            index: 1,
            ...baseHandlers()
        });

        expect(card.querySelector('.saved-game-details h3')?.textContent).toBe('Hawks vs Lions');
        expect(card.querySelector('.saved-game-meta-row')?.textContent).toContain('0 events');
    });

    test('renders competition pill, External format guardrail popover, and Auto-Convert trigger', () => {
        const onAutoConvert = jest.fn();
        const card = createGameCard({
            game: {
                id: 'g-ext',
                teams: 'h1m 20261121 fire v hcm converted',
                events: [{ event: 'Custom Clip 1', timeMs: 5000 }]
            },
            index: 0,
            ...baseHandlers(),
            onAutoConvert
        });

        expect(card.querySelector('.saved-game-details h3')?.textContent).toBe('Fire vs HCM');
        expect(card.querySelector('.saved-game-comp-pill')?.textContent).toBe('H1M');
        expect(card.querySelector('.saved-game-pill-warning')?.textContent).toBe('External format');

        const seqBtn = card.querySelector('.saved-game-sequences');
        expect(seqBtn?.disabled).toBe(true);

        const reportMenuItem = Array.from(card.querySelectorAll('.saved-game-menu-item'))
            .find(el => el.textContent.includes('Match report'));
        expect(reportMenuItem?.disabled).toBe(true);
        expect(reportMenuItem?.textContent).toContain('Requires Matchlib event format');

        const infoBtn = card.querySelector('.saved-game-info-btn');
        const popover = card.querySelector('.saved-game-mapping-popover');
        expect(popover?.classList.contains('hidden')).toBe(true);

        infoBtn.click();
        expect(popover?.classList.contains('hidden')).toBe(false);
        expect(popover?.textContent).toContain('Needs event mapping');
        expect(popover?.textContent).toContain('Matches common export labels automatically');

        card.querySelector('.saved-game-autoconvert-btn').click();
        expect(onAutoConvert).toHaveBeenCalledTimes(1);
    });

    test('renders Partially mapped pill, enabled Key Sequences and Match report, coverage popover, and inline conversion notice', () => {
        const handlers = baseHandlers();
        const onAutoConvert = jest.fn();
        const onDismissConversionNotice = jest.fn();
        const events = [
            { event: 'FIRE CE', timeMs: 1000 },
            { event: 'FIRE SHOT', timeMs: 2000 },
            { event: 'HCM GOAL', timeMs: 3000 },
            { event: 'Custom Press 1', timeMs: 4000 },
            { event: 'Custom Press 2', timeMs: 5000 },
            { event: 'Custom Press 3', timeMs: 6000 }
        ];
        const card = createGameCard({
            game: {
                id: 'g-partial',
                teams: 'Fire vs HCM',
                events
            },
            index: 0,
            ...handlers,
            onAutoConvert,
            conversionNotice: { text: 'Converted 182 of 210 events' },
            onDismissConversionNotice
        });

        expect(card.querySelector('.saved-game-pill-warning')?.textContent).toBe('Partially mapped');

        const seqBtn = card.querySelector('.saved-game-sequences');
        expect(seqBtn?.disabled).toBe(false);
        seqBtn.click();
        expect(handlers.onSequenceTrial).toHaveBeenCalledTimes(1);

        const reportMenuItem = Array.from(card.querySelectorAll('.saved-game-menu-item'))
            .find(el => el.textContent.includes('Match report'));
        expect(reportMenuItem?.disabled).toBe(false);
        reportMenuItem.click();
        expect(handlers.onMatchReport).toHaveBeenCalledTimes(1);

        const infoBtn = card.querySelector('.saved-game-info-btn');
        const popover = card.querySelector('.saved-game-mapping-popover');
        expect(popover?.classList.contains('hidden')).toBe(true);
        infoBtn.click();
        expect(popover?.classList.contains('hidden')).toBe(false);
        expect(popover?.textContent).toContain('3 of 6 events recognized');
        card.querySelector('.saved-game-autoconvert-btn').click();
        expect(onAutoConvert).toHaveBeenCalledTimes(1);

        const notice = card.querySelector('.saved-game-conversion-notice');
        expect(notice?.textContent).toContain('Converted 182 of 210 events');
        card.querySelector('.saved-game-conversion-notice-close').click();
        expect(card.querySelector('.saved-game-conversion-notice')).toBeNull();
        expect(onDismissConversionNotice).toHaveBeenCalledTimes(1);
    });

    test('shows inline dry-run confirmation when events will be dropped, supports Cancel and Confirm, and renders unmapped labels safely', () => {
        const onAutoConvert = jest.fn();
        const xssLabel = '<img src=x onerror=alert(1)>';
        const onPreviewConvert = jest.fn().mockReturnValue({
            converted: true,
            originalCount: 10,
            mappedCount: 4,
            droppedCount: 6,
            unmappedLabels: ['Custom Press 1', 'Outlet Shape', xssLabel, 'Trap Right', 'High Line'],
            totalUnmappedTypes: 8
        });

        const card = createGameCard({
            game: {
                id: 'g-confirm',
                teams: 'Thunder vs Blaze',
                events: [
                    { event: 'THUNDER BS2', timeMs: 1000 },
                    { event: 'THUNDER CE', timeMs: 2000 },
                    { event: 'Custom Press 1', timeMs: 3000 },
                    { event: 'Outlet Shape', timeMs: 4000 }
                ]
            },
            index: 0,
            ...baseHandlers(),
            onAutoConvert,
            onPreviewConvert
        });

        card.querySelector('.saved-game-info-btn').click();
        card.querySelector('.saved-game-autoconvert-btn').click();

        expect(onPreviewConvert).toHaveBeenCalledTimes(1);
        expect(onAutoConvert).not.toHaveBeenCalled();

        const popover = card.querySelector('.saved-game-mapping-popover');
        expect(popover.textContent).toContain('Remove 6 unmapped events?');
        expect(popover.textContent).toContain("Converts 4 of 10 events. 6 custom events can't be mapped and will be removed.");
        expect(popover.textContent).toContain('Originals are kept in ⋮ → Restore original events.');
        expect(popover.textContent).toContain('+3 more');
        expect(popover.querySelector('img')).toBeNull();
        expect(popover.textContent).toContain(xssLabel);

        // Cancel returns to initial view without converting
        card.querySelector('.saved-game-convert-cancel-btn').click();
        expect(popover.textContent).toContain('2 of 4 events recognized');
        expect(onAutoConvert).not.toHaveBeenCalled();

        // Confirm executes conversion once
        card.querySelector('.saved-game-autoconvert-btn').click();
        card.querySelector('.saved-game-convert-confirm-btn').click();
        expect(onAutoConvert).toHaveBeenCalledTimes(1);
    });

    test('converts immediately without confirmation pause when droppedCount is 0', () => {
        const onAutoConvert = jest.fn();
        const onPreviewConvert = jest.fn().mockReturnValue({
            converted: true,
            originalCount: 4,
            mappedCount: 4,
            droppedCount: 0,
            unmappedLabels: [],
            totalUnmappedTypes: 0
        });

        const card = createGameCard({
            game: {
                id: 'g-clean',
                teams: 'Fire vs HCM',
                events: [
                    { event: 'FIRE CE', timeMs: 1000 },
                    { event: 'Custom 1', timeMs: 2000 }
                ]
            },
            index: 0,
            ...baseHandlers(),
            onAutoConvert,
            onPreviewConvert
        });

        card.querySelector('.saved-game-info-btn').click();
        card.querySelector('.saved-game-autoconvert-btn').click();

        expect(onPreviewConvert).toHaveBeenCalledTimes(1);
        expect(onAutoConvert).toHaveBeenCalledTimes(1);
        expect(card.querySelector('.saved-game-convert-confirm-btn')).toBeNull();
    });
});
