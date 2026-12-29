import { parseMatchDisplayInfo } from './gameUtils.js';

export const DEFAULT_SAVED_GAMES_WINDOW = 15;

/**
 * Applies the default recent-match window to a filtered saved-games list.
 * Bypasses the window when expanded or when a non-empty search query is active.
 *
 * @template T
 * @param {Array<{ game: T, index: number }>} filteredGames
 * @param {{ expanded?: boolean, searchQuery?: string | null, windowSize?: number }} [options]
 * @returns {{ visibleGames: Array<{ game: T, index: number }>, remainingCount: number, isWindowed: boolean }}
 */
export function applySavedGamesWindow(filteredGames, options = {}) {
    if (!Array.isArray(filteredGames)) {
        return { visibleGames: [], remainingCount: 0, isWindowed: false };
    }

    const expanded = Boolean(options && options.expanded);
    const hasSearch = typeof options?.searchQuery === 'string' && options.searchQuery.trim().length > 0;
    const rawWindow = Number(options?.windowSize);
    const windowSize = Number.isFinite(rawWindow) && rawWindow > 0 ? rawWindow : DEFAULT_SAVED_GAMES_WINDOW;

    if (expanded || hasSearch || filteredGames.length <= windowSize) {
        return {
            visibleGames: filteredGames,
            remainingCount: 0,
            isWindowed: false
        };
    }

    return {
        visibleGames: filteredGames.slice(0, windowSize),
        remainingCount: filteredGames.length - windowSize,
        isWindowed: true
    };
}

/**
 * Filters saved games by a text query while preserving each game's original array index.
 *
 * @template T
 * @param {T[]} games
 * @param {string | null | undefined} query
 * @returns {Array<{ game: T, index: number }>}
 */
export function filterSavedGames(games, query) {
    if (!Array.isArray(games)) {
        return [];
    }

    const normalizedQuery = typeof query === 'string' ? query.trim().toLowerCase() : '';
    const indexedGames = games.map((game, index) => ({ game, index }));

    if (!normalizedQuery) {
        return indexedGames;
    }

    return indexedGames.filter(({ game, index }) => {
        const record = /** @type {any} */ (game || {});
        const { title, competition, rawTitle } = parseMatchDisplayInfo(record, index);
        const team1Name = record.team1 && record.team1.name ? String(record.team1.name) : '';
        const team2Name = record.team2 && record.team2.name ? String(record.team2.name) : '';
        const searchable = `${title} ${competition || ''} ${rawTitle} ${team1Name} ${team2Name}`.toLowerCase();
        return searchable.includes(normalizedQuery);
    });
}
