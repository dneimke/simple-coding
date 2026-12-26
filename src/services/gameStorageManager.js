/**
 * GameStorageManager - Manages saved games with automatic limits and storage monitoring
 *
 * Provides efficient management of saved games in localStorage with:
 * - Automatic pruning of oldest games when exceeding limits
 * - Storage quota monitoring and warnings
 * - Methods for saving, loading, and managing games
 */

import { storageService } from './storageService.js';
import { logger } from '../utils/formatUtils.js';
import { notificationService } from './notificationService.js';

export function generateGameId() {
    return 'game-' + Math.random().toString(36).substr(2, 9) + '-' + Date.now();
}

/**
 * Finds a game by id in a games array
 * @param {Array} gamesArray
 * @param {string} gameId
 * @returns {{ game: Object|null, index: number }}
 */
export function findGameInArray(gamesArray, gameId) {
    if (!Array.isArray(gamesArray)) return { game: null, index: -1 };
    const index = gamesArray.findIndex(g => g && g.id === gameId);
    return { game: index >= 0 ? gamesArray[index] : null, index };
}

function standardizeEvent(evt) {
    return {
        ...evt,
        isFavorite: Boolean(evt.isFavorite)
    };
}

function extractTeamsName(existing, metadata) {
    if (metadata.teams) return metadata.teams;
    if (existing) {
        return existing.teams || (existing.metadata && existing.metadata.teams) || null;
    }
    return null;
}

function extractTimestamp(existing) {
    if (existing) {
        return existing.timestamp || (existing.metadata && existing.metadata.timestamp) || new Date().toISOString();
    }
    return new Date().toISOString();
}

function calculateElapsedTime(existing, standardEvents) {
    let maxMs = 0;
    for (let i = 0; i < standardEvents.length; i++) {
        const ms = Number(standardEvents[i].timeMs) || 0;
        if (ms > maxMs) maxMs = ms;
    }
    const existingElapsed = Number(existing && existing.elapsedTime) || 0;
    const reconciled = Math.max(existingElapsed, maxMs);
    const shouldInclude = (existing && existing.elapsedTime !== undefined) || maxMs > 0;
    return { reconciled, shouldInclude };
}

function buildMergedGame(existing, gameId, standardEvents, metadata) {
    const teamsName = extractTeamsName(existing, metadata);
    const timestamp = extractTimestamp(existing);
    const { reconciled, shouldInclude } = calculateElapsedTime(existing, standardEvents);

    const mergedMetadata = Object.assign({}, existing && existing.metadata, metadata, {
        lastUpdated: new Date().toISOString()
    });

    const mergedGame = Object.assign({}, existing, {
        id: gameId,
        events: standardEvents,
        teams: teamsName,
        timestamp,
        metadata: mergedMetadata
    });

    if (shouldInclude) {
        mergedGame.elapsedTime = reconciled;
    }
    return mergedGame;
}

function mergeUpdatedGameRecord(existing, updatedData) {
    const base = existing || {};
    const extraMeta = updatedData && updatedData.metadata ? updatedData.metadata : {};
    const nextMeta = Object.assign({}, base.metadata, extraMeta, {
        lastUpdated: new Date().toISOString()
    });
    return Object.assign({}, base, updatedData, { metadata: nextMeta });
}

export class GameStorageManager {
    /**
     * Initialize the GameStorageManager
     * @param {number} maxGames - Maximum number of games to store (Infinity for uncapped)
     * @param {string} storageKey - localStorage key for saved games
     */
    constructor(maxGames = Infinity, storageKey = 'fieldHockeyGames_v1') {
        this.MAX_GAMES = maxGames;
        this.STORAGE_KEY = storageKey;
        this._cachedRaw = null;
        this._cachedGames = null;
        this._listeners = new Set();
    }

    addChangeListener(listener) {
        if (typeof listener === 'function') {
            this._listeners.add(listener);
            return () => this._listeners.delete(listener);
        }
        return () => {};
    }

    _notifyChange(gameId, action) {
        this._listeners.forEach(fn => {
            try {
                fn({ gameId, action });
            } catch (err) {
                logger.error('Error in gameStorageManager change listener:', err);
            }
        });
    }

    _updateCache(games) {
        this._cachedRaw = typeof localStorage !== 'undefined' ? localStorage.getItem(this.STORAGE_KEY) : null;
        this._cachedGames = Array.isArray(games) ? [...games] : null;
    }

    invalidateCache() {
        this._cachedRaw = null;
        this._cachedGames = null;
    }

    /**
     * Saves a game to localStorage, pruning oldest if exceeding max limit
     * @param {Object} game - Game object to save
     * @returns {boolean|Object} True if saved successfully, error object if failed
     * @throws {Error} If storage quota is exceeded
     */
    saveGame(game) {
        try {
            // Ensure game has required properties
            if (!game || !game.timestamp) {
                throw new Error('Invalid game data');
            }

            const games = this.getAllGames();

            // Add new game at the beginning (most recent first)
            const newGame = { id: generateGameId(), ...game };
            games.unshift(newGame);

            // Prune only if an explicit finite positive cap is configured
            if (Number.isFinite(this.MAX_GAMES) && this.MAX_GAMES > 0 && games.length > this.MAX_GAMES) {
                games.splice(this.MAX_GAMES);
                logger.log(`Pruned game list to ${this.MAX_GAMES} games`);
            }

            const result = storageService.setItem(this.STORAGE_KEY, games);

            if (result === true) {
                this._updateCache(games);
                logger.log('Game saved successfully.');
                this._notifyChange(newGame.id, 'save');
                return true;
            } else {
                logger.error('Error saving game:', result.message);
                return result;
            }
        } catch (error) {
            logger.error('Error in GameStorageManager.saveGame:', error);

            if (this._isQuotaError(error)) {
                throw new Error('Storage quota exceeded. Please export and remove some games.');
            }
            throw error;
        }
    }

    /**
     * Upserts a game by id with updated events and metadata.
     * Preserves existing game fields (timestamp, elapsedTime, teams) when present.
     * @param {string} gameId
     * @param {Array} events
     * @param {Object} [metadata]
     * @returns {boolean} True if saved successfully
     */
    upsertGame(gameId, events = [], metadata = {}) {
        try {
            const games = this.getAllGames();
            const standardEvents = events.map(standardizeEvent);
            const { game: existing, index } = findGameInArray(games, gameId);
            const mergedGame = buildMergedGame(existing, gameId, standardEvents, metadata);

            if (index >= 0) {
                games[index] = mergedGame;
            } else {
                games.unshift(mergedGame);
                if (Number.isFinite(this.MAX_GAMES) && this.MAX_GAMES > 0 && games.length > this.MAX_GAMES) {
                    games.splice(this.MAX_GAMES);
                }
            }

            const result = storageService.setItem(this.STORAGE_KEY, games);
            if (result === true) {
                this._updateCache(games);
                this._notifyChange(gameId, 'upsert');
                return true;
            }
            logger.error('Error saving game:', result.message);
            return false;
        } catch (error) {
            logger.error('Error in GameStorageManager.upsertGame:', error);
            return false;
        }
    }

    /**
     * Gets all saved games from localStorage
     * @returns {Array} Array of game objects
     */
    getAllGames() {
        try {
            const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(this.STORAGE_KEY) : null;
            if (raw && raw === this._cachedRaw && Array.isArray(this._cachedGames)) {
                return [...this._cachedGames];
            }
            const games = storageService.getItem(this.STORAGE_KEY);
            if (Array.isArray(games)) {
                this._cachedRaw = raw;
                this._cachedGames = [...games];
                return games;
            }
            return [];
        } catch (error) {
            logger.error('Error retrieving games:', error);
            return [];
        }
    }

    /**
     * Gets all saved games, assigning and persisting an id for any game without one
     * @returns {Array} Array of game objects, each with an id
     */
    ensureGameIds() {
        const games = this.getAllGames();
        let changed = false;
        games.forEach(game => {
            if (game && !game.id) {
                game.id = generateGameId();
                changed = true;
            }
        });

        if (changed) {
            const result = storageService.setItem(this.STORAGE_KEY, games);
            if (result === true) {
                this._updateCache(games);
            } else {
                logger.error('Error persisting game ids:', result.message);
            }
        }
        return games;
    }

    /**
     * Gets a specific game by its id
     * @param {string} id - Id of the game to retrieve
     * @returns {Object|null} Game object if found, null otherwise
     */
    getGameById(id) {
        if (!id) return null;
        return this.ensureGameIds().find(game => game && game.id === id) || null;
    }

    /**
     * Updates a saved game
     * @param {number} index - Index of the game to update
     * @param {Object} updatedData - Updated game data
     * @returns {boolean|Object} True if successful, error object if failed
     */
    updateGame(index, updatedData) {
        try {
            const games = this.getAllGames();
            if (index >= 0 && index < games.length) {
                games[index] = mergeUpdatedGameRecord(games[index], updatedData);

                const result = storageService.setItem(this.STORAGE_KEY, games);

                if (result === true) {
                    this._updateCache(games);
                    logger.log('Game updated successfully.');
                    const gameId = games[index] && games[index].id;
                    this._notifyChange(gameId, 'update');
                    return true;
                } else {
                    logger.error('Error updating game:', result.message);
                    return result;
                }
            } else {
                logger.warn('Invalid game index for update.');
                return false;
            }
        } catch (error) {
            logger.error('Error updating game:', error);
            return false;
        }
    }

    /**
     * Removes a game from storage
     * @param {number} index - Index of game to remove
     * @returns {boolean|Object} True if successful, error object if failed
     */
    removeGame(index) {
        try {
            const games = this.getAllGames();
            if (index >= 0 && index < games.length) {
                const removedId = games[index] && games[index].id;
                games.splice(index, 1);
                const result = storageService.setItem(this.STORAGE_KEY, games);

                if (result === true) {
                    this._updateCache(games);
                    logger.log('Game deleted successfully.');
                    this._notifyChange(removedId, 'remove');
                    return true;
                } else {
                    logger.error('Error deleting game:', result.message);
                    return result;
                }
            } else {
                logger.warn('Invalid game index for deletion.');
                return false;
            }
        } catch (error) {
            logger.error('Error removing game:', error);
            return false;
        }
    }

    /**
     * Calculates and returns current storage usage statistics
     * @returns {Object} Storage usage info
     */
    getStorageUsage() {
        try {
            // Calculate size of games data
            const games = this.getAllGames();
            const gamesJson = JSON.stringify(games);
            const usedBytes = new Blob([gamesJson]).size;

            // Calculate total localStorage usage
            let totalUsage = 0;
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                const value = localStorage.getItem(key) || '';
                totalUsage += new Blob([key, value]).size;
            }

            // Approximate storage limit (varies by browser)
            // Conservative estimate of 5MB
            const estimatedLimit = 5 * 1024 * 1024;

            return {
                gamesCount: games.length,
                used: usedBytes,
                usedMB: (usedBytes / (1024 * 1024)).toFixed(2),
                totalUsed: totalUsage,
                totalUsedMB: (totalUsage / (1024 * 1024)).toFixed(2),
                limit: estimatedLimit,
                percentage: Math.round((totalUsage / estimatedLimit) * 100)
            };
        } catch (error) {
            logger.error('Error calculating storage usage:', error);
            return {
                gamesCount: 0,
                used: 0,
                usedMB: '0.00',
                totalUsed: 0,
                totalUsedMB: '0.00',
                percentage: 0
            };
        }
    }

    /**
     * Helper method to determine if error is related to storage quota
     * @private
     */
    _isQuotaError(error) {
        return (
            error.name === 'QuotaExceededError' ||
            error.name === 'NS_ERROR_DOM_QUOTA_REACHED' || // Firefox
            (error.message && error.message.includes('quota'))
        );
    }
}

// Export a singleton instance for easy access
export const gameStorageManager = new GameStorageManager();
