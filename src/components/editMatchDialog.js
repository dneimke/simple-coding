import { openModalWithPromise } from '../utils/domUtils.js';
import { TEAM_PALETTE, getTeamColor } from './teamPalette.js';

/**
 * Validates match title and optional team colours for a saved game.
 * @param {string} title
 * @param {Array<string>|null} teamColors
 * @returns {string|null} Validation error message, or null when valid
 */
export function validateEditMatch(title, teamColors) {
    if (typeof title !== 'string' || title.trim().length === 0) {
        return 'Enter a match name.';
    }
    if (teamColors === null || teamColors === undefined) {
        return null;
    }
    if (!Array.isArray(teamColors) || teamColors.length !== 2) {
        return 'Pick valid colours for both teams.';
    }
    const [c1, c2] = teamColors;
    if (!getTeamColor(c1) || !getTeamColor(c2)) {
        return 'Pick valid colours for both teams.';
    }
    if (c1 === c2) {
        return 'Team colours must be different.';
    }
    return null;
}

function resolveInitialColors(game) {
    const raw = game?.teamColors || game?.metadata?.teamColors;
    if (Array.isArray(raw) && raw.length >= 2 && getTeamColor(raw[0]) && getTeamColor(raw[1]) && raw[0] !== raw[1]) {
        return [raw[0], raw[1]];
    }
    return [null, null];
}

function resolveInitialTitle(game, index) {
    const candidates = [game?.teams, game?.name, game?.metadata?.teams];
    const match = candidates.find(v => typeof v === 'string' && v.trim().length > 0);
    return match ? match.trim() : `Game ${index + 1}`;
}

/**
 * Opens the Edit Match modal to update a saved game's title and team colours.
 * @param {Object} game
 * @param {number} index
 * @returns {Promise<{teams: string, teamColors: Array<string>|null}|null>}
 */
export function openEditMatchDialog(game, index) {
    const modal = document.getElementById('editMatchModal');
    const form = document.getElementById('editMatchForm');
    const cancelButton = document.getElementById('editMatchCancel');
    const clearButton = document.getElementById('editMatchClearColors');
    const errorMessage = document.getElementById('editMatchError');
    const titleInput = /** @type {HTMLInputElement | null} */ (document.getElementById('editMatchTitleInput'));
    const swatchContainers = [1, 2].map(slot => document.getElementById(`editMatchSwatches${slot}`));

    if (!modal || !form || !titleInput) {
        return Promise.resolve(null);
    }

    const colors = resolveInitialColors(game);
    titleInput.value = resolveInitialTitle(game, index);

    const renderSwatches = () => {
        swatchContainers.forEach((container, slotIdx) => {
            if (!container) return;
            const otherColor = colors[1 - slotIdx];
            container.replaceChildren(...TEAM_PALETTE.map(color => {
                const swatch = document.createElement('button');
                swatch.type = 'button';
                swatch.className = `swatch team-color-${color.id}`;
                swatch.title = color.name;
                swatch.setAttribute('aria-label', `Team ${slotIdx + 1} ${color.name}`);
                swatch.setAttribute('aria-pressed', String(colors[slotIdx] === color.id));
                swatch.classList.toggle('is-selected', colors[slotIdx] === color.id);
                swatch.disabled = Boolean(otherColor && color.id === otherColor);
                swatch.addEventListener('click', () => {
                    colors[slotIdx] = color.id;
                    renderSwatches();
                });
                return swatch;
            }));
        });
    };

    const handleClear = () => {
        colors[0] = null;
        colors[1] = null;
        renderSwatches();
    };

    const showError = (message) => {
        if (!errorMessage) return;
        errorMessage.textContent = message ?? '';
        errorMessage.classList.toggle('hidden', !message);
    };

    clearButton?.addEventListener('click', handleClear);
    renderSwatches();
    showError(null);
    modal.classList.remove('hidden');
    titleInput.focus();
    titleInput.select();

    return openModalWithPromise({ modal, form, cancelButton }, (close) => {
        const title = titleInput.value.trim();
        const hasAnyColor = Boolean(colors[0] || colors[1]);
        const nextColors = hasAnyColor ? [colors[0], colors[1]] : null;
        const error = validateEditMatch(title, nextColors);
        if (error) {
            showError(error);
            return;
        }
        close({ teams: title, teamColors: nextColors });
    }).finally(() => {
        clearButton?.removeEventListener('click', handleClear);
    });
}
