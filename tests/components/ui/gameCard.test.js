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

    test('renders Review and Report primary buttons and plain-English overflow menu without duplicate Match Report', () => {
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
        expect(card.querySelector('.saved-game-report')?.textContent).toContain('Report');

        const menuItems = Array.from(card.querySelectorAll('.saved-game-menu-item')).map(el => el.textContent.trim());
        expect(menuItems).not.toContain('Match Report');
        expect(menuItems).toEqual([
            'Continue coding',
            'View log',
            'Add Events from File…',
            'Export for Sportscode',
            'Sequence trial',
            'Rename',
            'Delete'
        ]);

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
        expect(card.querySelector('img')).toBeNull();
        expect(card.querySelector('.saved-game-details h3')?.textContent).toBe(xssTitle);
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
