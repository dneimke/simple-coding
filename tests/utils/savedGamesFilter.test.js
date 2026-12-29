import { filterSavedGames, applySavedGamesWindow, DEFAULT_SAVED_GAMES_WINDOW } from '../../src/utils/savedGamesFilter.js';

describe('filterSavedGames', () => {
    const sampleGames = [
        { id: '1', teams: 'Fire vs Tigers', timestamp: 1700000000000 },
        { id: '2', teams: 'NSW Pride vs Brisbane Blaze', timestamp: 1700001000000 },
        { id: '3', teams: 'Perth Thundersticks vs NSW Pride', timestamp: 1700002000000 },
        { id: '4', teams: '', timestamp: 1700003000000 }
    ];

    it('returns all games with original indices when query is empty or whitespace', () => {
        expect(filterSavedGames(sampleGames, '')).toEqual([
            { game: sampleGames[0], index: 0 },
            { game: sampleGames[1], index: 1 },
            { game: sampleGames[2], index: 2 },
            { game: sampleGames[3], index: 3 }
        ]);
        expect(filterSavedGames(sampleGames, '   ')).toHaveLength(4);
        expect(filterSavedGames(sampleGames, null)).toHaveLength(4);
        expect(filterSavedGames(sampleGames, undefined)).toHaveLength(4);
    });

    it('filters games case-insensitively and preserves original indices', () => {
        const results = filterSavedGames(sampleGames, 'pride');
        expect(results).toEqual([
            { game: sampleGames[1], index: 1 },
            { game: sampleGames[2], index: 2 }
        ]);
    });

    it('trims whitespace around the search query', () => {
        const results = filterSavedGames(sampleGames, '  fire  ');
        expect(results).toEqual([{ game: sampleGames[0], index: 0 }]);
    });

    it('matches fallback title when teams is empty', () => {
        const results = filterSavedGames(sampleGames, 'game 4');
        expect(results).toEqual([{ game: sampleGames[3], index: 3 }]);
    });

    it('matches team1/team2 names when teams string is absent', () => {
        const gamesWithTeamObjs = [
            { id: 'a', team1: { name: 'NSW Pride' }, team2: { name: 'Adelaide Fire' } }
        ];
        expect(filterSavedGames(gamesWithTeamObjs, 'adelaide')).toEqual([
            { game: gamesWithTeamObjs[0], index: 0 }
        ]);
    });

    it('matches both raw filename tokens and humanized title/competition tags', () => {
        const importedGames = [
            { id: 'imp-1', teams: 'h1m 20261121 fire v hcm converted' }
        ];
        expect(filterSavedGames(importedGames, 'h1m')).toHaveLength(1);
        expect(filterSavedGames(importedGames, 'Fire vs HCM')).toHaveLength(1);
        expect(filterSavedGames(importedGames, 'converted')).toHaveLength(1);
    });

    it('returns an empty array when nothing matches or input is invalid', () => {
        expect(filterSavedGames(sampleGames, 'nonexistent')).toEqual([]);
        expect(filterSavedGames([], 'pride')).toEqual([]);
        expect(filterSavedGames(null, 'pride')).toEqual([]);
    });
});

describe('applySavedGamesWindow', () => {
    const makeGames = count => Array.from({ length: count }, (_, i) => ({
        game: { id: `g-${i}`, teams: `Team A vs Team ${i}` },
        index: i
    }));

    it('defaults to a 15-game window when more than 15 games exist and search is empty', () => {
        expect(DEFAULT_SAVED_GAMES_WINDOW).toBe(15);
        const items = makeGames(52);
        const result = applySavedGamesWindow(items, { expanded: false, searchQuery: '' });

        expect(result.visibleGames).toHaveLength(15);
        expect(result.visibleGames[0].index).toBe(0);
        expect(result.visibleGames[14].index).toBe(14);
        expect(result.remainingCount).toBe(37);
        expect(result.isWindowed).toBe(true);
    });

    it('returns all games with remainingCount 0 when expanded or at/below window size', () => {
        const underLimit = makeGames(15);
        expect(applySavedGamesWindow(underLimit, { expanded: false, searchQuery: '' })).toEqual({
            visibleGames: underLimit,
            remainingCount: 0,
            isWindowed: false
        });

        const manyGames = makeGames(25);
        expect(applySavedGamesWindow(manyGames, { expanded: true, searchQuery: '' })).toEqual({
            visibleGames: manyGames,
            remainingCount: 0,
            isWindowed: false
        });
    });

    it('bypasses the window when a non-empty search query is active', () => {
        const items = makeGames(22);
        const result = applySavedGamesWindow(items, { expanded: false, searchQuery: 'Team' });

        expect(result.visibleGames).toHaveLength(22);
        expect(result.remainingCount).toBe(0);
        expect(result.isWindowed).toBe(false);
    });

    it('treats whitespace-only search queries as inactive and handles invalid input safely', () => {
        const items = makeGames(20);
        const whitespaceResult = applySavedGamesWindow(items, { expanded: false, searchQuery: '   ' });
        expect(whitespaceResult.visibleGames).toHaveLength(15);
        expect(whitespaceResult.remainingCount).toBe(5);
        expect(whitespaceResult.isWindowed).toBe(true);

        expect(applySavedGamesWindow(null)).toEqual({
            visibleGames: [],
            remainingCount: 0,
            isWindowed: false
        });
    });
});
