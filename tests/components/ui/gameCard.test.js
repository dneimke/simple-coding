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

        expect(card.querySelector('.saved-game-details h3')?.textContent).toBe('SYDNEY vs MELBOURNE');
        expect(card.querySelector('.saved-game-subtitle')).toBeNull();
        expect(card.querySelector('.saved-game-fallback-mark')).not.toBeNull();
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
});
