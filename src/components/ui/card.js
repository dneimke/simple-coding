/**
 * Card UI components
 * @module components/ui/card
 */
import { createButton, createIconButton } from './button.js';
import { generateGameXml, getInvalidEvents } from '../../utils/xmlUtils.js';
import { calculateNextMenuIndex } from '../../utils/domUtils.js';

let openGameMenu = null;

const closeGameMenu = () => {
    if (!openGameMenu) return;
    const { menu, toggle } = openGameMenu;
    menu.classList.add('hidden');
    toggle.setAttribute('aria-expanded', 'false');
    openGameMenu = null;
    document.removeEventListener('click', onDocumentClick, true);
    document.removeEventListener('keydown', onDocumentKeydown);
};

function onDocumentClick(e) {
    if (openGameMenu && !openGameMenu.wrapper.contains(e.target)) {
        closeGameMenu();
    }
}

function onDocumentKeydown(e) {
    if (e.key !== 'Escape' || !openGameMenu) return;
    const { toggle } = openGameMenu;
    closeGameMenu();
    toggle.focus();
}

const openMenu = (wrapper, toggle, menu) => {
    closeGameMenu();
    menu.classList.remove('hidden');
    toggle.setAttribute('aria-expanded', 'true');
    openGameMenu = { wrapper, toggle, menu };
    // Capture phase, because card buttons stop propagation of their clicks
    document.addEventListener('click', onDocumentClick, true);
    document.addEventListener('keydown', onDocumentKeydown);
    menu.querySelector('[role="menuitem"]')?.focus({ preventScroll: true });
    menu.scrollIntoView?.({ block: 'nearest' });
};

/**
 * Builds the overflow menu for a saved game's secondary actions
 * @param {string} title - Game name, used in the toggle's accessible label
 * @param {Array<{text: string, onClick: Function, danger?: boolean, icon?: string}>} items - Menu items in display order
 * @returns {HTMLDivElement} Wrapper holding the toggle and the menu
 */
const createGameMenu = (title, items) => {
    const wrapper = document.createElement('div');
    wrapper.className = 'saved-game-more';

    const menu = document.createElement('div');
    menu.className = 'saved-game-menu hidden';
    menu.setAttribute('role', 'menu');

    const toggle = createIconButton({
        icon: '<i class="fas fa-ellipsis-vertical" aria-hidden="true"></i>',
        ariaLabel: `More actions for ${title}`,
        type: 'ghost'
    });
    toggle.type = 'button';
    toggle.setAttribute('aria-haspopup', 'menu');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.onclick = (e) => {
        e.stopPropagation();
        if (openGameMenu && openGameMenu.menu === menu) {
            closeGameMenu();
        } else {
            openMenu(wrapper, toggle, menu);
        }
    };

    const menuItems = [];
    const menuNodes = items.map((entry) => {
        if (entry.divider) {
            const divider = document.createElement('hr');
            divider.className = 'saved-game-menu-divider';
            divider.setAttribute('role', 'separator');
            return divider;
        }

        const { text, onClick, danger, icon } = entry;
        const item = document.createElement('button');
        item.type = 'button';
        item.className = danger ? 'saved-game-menu-item saved-game-menu-item-danger' : 'saved-game-menu-item';
        item.setAttribute('role', 'menuitem');
        item.textContent = text;
        if (icon) {
            const mark = document.createElement('i');
            mark.className = `fas ${icon} saved-game-menu-icon`;
            mark.setAttribute('aria-hidden', 'true');
            if (item.insertBefore) item.insertBefore(mark, item.firstChild);
            else item.append(mark);
        }
        item.onclick = (e) => {
            e.stopPropagation();
            closeGameMenu();
            onClick(e);
        };
        menuItems.push(item);
        return item;
    });

    menu.onkeydown = (e) => {
        if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return;
        e.preventDefault();
        const step = e.key === 'ArrowDown' ? 1 : -1;
        const current = menuItems.indexOf(document.activeElement);
        const next = calculateNextMenuIndex(current, step, menuItems.length);
        if (next >= 0) menuItems[next].focus();
    };

    menu.append(...menuNodes);
    wrapper.append(toggle, menu);
    return wrapper;
};

/**
 * Creates a basic card container with Tailwind styling
 *
 * @param {Object} options - Card configuration
 * @param {string|HTMLElement} [options.header] - Card header content
 * @param {string|HTMLElement} [options.body] - Card body content
 * @param {string|HTMLElement} [options.footer] - Card footer content
 * @param {string} [options.className] - Additional CSS classes
 * @returns {HTMLDivElement} The created card element
 */
export const createCard = ({
    header = null,
    body = null,
    footer = null,
    className = ''
}) => {
    const card = document.createElement('div');
    card.className = `surface overflow-hidden ${className}`;

    // Add header if provided
    if (header) {
        const headerElement = document.createElement('div');
        headerElement.className = 'card-header';

        if (typeof header === 'string') {
            headerElement.innerHTML = header;
        } else {
            headerElement.appendChild(header);
        }

        card.appendChild(headerElement);
    }

    // Add body if provided
    if (body) {
        const bodyElement = document.createElement('div');
        bodyElement.className = 'card-body';

        if (typeof body === 'string') {
            bodyElement.innerHTML = body;
        } else {
            bodyElement.appendChild(body);
        }

        card.appendChild(bodyElement);
    }

    // Add footer if provided
    if (footer) {
        const footerElement = document.createElement('div');
        footerElement.className = 'card-footer';

        if (typeof footer === 'string') {
            footerElement.innerHTML = footer;
        } else {
            footerElement.appendChild(footer);
        }

        card.appendChild(footerElement);
    }

    return card;
};

/**
 * Creates a card for displaying saved game information
 * * @param {Object} options - Game card configuration
 * @param {Object} options.game - Game data object containing events, timestamp, etc.
 * @param {number} options.index - Index of the game in the list
 * @param {Function} options.onDelete - Delete game handler
 * @param {Function} options.onRename - Rename game handler
 * @param {Function} [options.onSelect] - Opens the game in Match Review, from the Review button, icon, or details
 * @param {Function} [options.onContinueCoding] - Opens the game directly in video coding mode from the More menu
 * @param {Function} [options.onViewLog] - Called when View log is chosen from the More menu
 * @param {Function} [options.onAppendXml] - Called when Append XML is chosen from the More menu
 * @returns {HTMLDivElement} The created game card element
 */
function ensureInvalidEventsModal() {
    if (document.getElementById('invalid-events-modal')) return;
    const modal = document.createElement('div');
    modal.id = 'invalid-events-modal';
    modal.className = 'modal hidden';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.innerHTML = `
        <div class="modal-panel">
            <h2 class="modal-title mb-4">Invalid Events</h2>
            <div id="invalid-events-list" class="max-h-60 overflow-y-auto"></div>
            <div class="modal-actions">
                <button id="closeInvalidEventsModal" type="button" class="btn btn-primary">Close</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
    document.getElementById('closeInvalidEventsModal').onclick = () => {
        modal.classList.add('hidden');
    };
}

function formatInvalidEventItem({ event, idx }) {
    const safeEvent = event || {};
    const name = typeof safeEvent.event === 'string' ? safeEvent.event : '<strong>(missing name)</strong>';
    const time = Number.isFinite(safeEvent.timeMs) ? safeEvent.timeMs : '<strong>(invalid time)</strong>';
    return `<div class="banner banner-error mb-2"><span><strong>Event #${idx + 1}:</strong> Name: ${name}, Time: ${time}</span></div>`;
}

function showInvalidEventsModal(game, invalidEvents) {
    const modal = document.getElementById('invalid-events-modal');
    const list = document.getElementById('invalid-events-list');
    if (!modal || !list) return;
    list.innerHTML = invalidEvents.map(formatInvalidEventItem).join('');
    modal.classList.remove('hidden');
}

const VALID_TEAM_COLORS = new Set([
    'red', 'maroon', 'orange', 'yellow', 'green', 'teal', 'sky', 'navy', 'purple', 'black'
]);

function firstNonEmptyString(values) {
    return values.find(v => typeof v === 'string' && v.trim().length > 0)?.trim() || null;
}

function resolveGameTitle(game, index) {
    const direct = firstNonEmptyString([game?.teams, game?.name, game?.metadata?.teams]);
    if (direct) return direct;

    const codes = game?.teamCodes;
    const hasTwoCodes = Array.isArray(codes) && codes.length >= 2;
    if (hasTwoCodes && codes[0]?.trim?.() && codes[1]?.trim?.()) {
        return `${codes[0].trim()} vs ${codes[1].trim()}`;
    }
    return `Game ${index + 1}`;
}

function resolveGameFileName(game) {
    const candidates = [
        game?.metadata?.videoFileName,
        game?.metadata?.xmlFileName,
        game?.videoFileName,
        game?.xmlFileName,
        game?.fileName
    ];
    for (const candidate of candidates) {
        if (typeof candidate === 'string' && candidate.trim().length > 0) {
            return candidate.trim();
        }
    }
    return null;
}

function resolveTeamColors(game) {
    const raw = game?.teamColors || game?.metadata?.teamColors;
    if (!Array.isArray(raw) || raw.length < 2) return null;
    const [c1, c2] = raw;
    if (typeof c1 === 'string' && typeof c2 === 'string' && VALID_TEAM_COLORS.has(c1) && VALID_TEAM_COLORS.has(c2)) {
        return [c1, c2];
    }
    return null;
}

function createGameCardEmblem(game, onSelect) {
    const icon = document.createElement('div');
    icon.className = 'saved-game-icon';
    icon.setAttribute('aria-hidden', 'true');

    const teamColors = resolveTeamColors(game);
    if (teamColors) {
        const emblem = document.createElement('div');
        emblem.className = 'saved-game-team-emblem';
        teamColors.forEach(color => {
            const swatch = document.createElement('span');
            swatch.className = `saved-game-team-swatch team-color-${color}`;
            emblem.appendChild(swatch);
        });
        icon.appendChild(emblem);
    } else {
        const fallbackImg = document.createElement('img');
        fallbackImg.className = 'saved-game-fallback-mark';
        fallbackImg.src = 'assets/icons/site-icon.png';
        fallbackImg.alt = '';
        icon.appendChild(fallbackImg);
    }

    if (onSelect) {
        icon.classList.add('cursor-pointer');
        icon.addEventListener('click', onSelect);
    }
    return icon;
}

function createGameCardDetails(game, title, onSelect) {
    const gameDetails = document.createElement('div');
    gameDetails.className = 'saved-game-details';

    const gameTitleRow = document.createElement('div');
    gameTitleRow.className = 'flex flex-wrap items-center gap-x-2';

    const gameTitle = document.createElement('h3');
    gameTitle.textContent = title;
    gameTitleRow.appendChild(gameTitle);

    const invalidEvents = getInvalidEvents(game);
    if (invalidEvents.length > 0) {
        const warningIcon = document.createElement('span');
        warningIcon.className = 'saved-game-warning';
        warningIcon.title = 'This game has invalid events';
        warningIcon.setAttribute('aria-label', 'Warning');
        warningIcon.setAttribute('role', 'img');
        warningIcon.innerHTML = '<i class="fas fa-exclamation-triangle"></i>';
        gameTitleRow.appendChild(warningIcon);

        const viewIssuesBtn = document.createElement('button');
        viewIssuesBtn.className = 'link-button saved-game-issues';
        viewIssuesBtn.textContent = 'View Issues';
        viewIssuesBtn.type = 'button';
        viewIssuesBtn.onclick = (e) => {
            e.stopPropagation();
            showInvalidEventsModal(game, invalidEvents);
        };
        gameTitleRow.appendChild(viewIssuesBtn);
    }

    const events = Array.isArray(game?.events) ? game.events : [];
    const parsedDate = game?.timestamp ? new Date(game.timestamp) : null;
    const hasValidDate = parsedDate && !Number.isNaN(parsedDate.getTime());

    const fileName = resolveGameFileName(game);

    const metaRow = document.createElement('div');
    metaRow.className = 'saved-game-meta-row';

    if (hasValidDate) {
        const gameTimestamp = document.createElement('span');
        gameTimestamp.className = 'saved-game-date';
        gameTimestamp.textContent = parsedDate.toLocaleString(undefined, {
            dateStyle: 'medium',
            timeStyle: 'short'
        });
        metaRow.appendChild(gameTimestamp);
    }

    const eventBadge = document.createElement('span');
    eventBadge.className = 'saved-game-pill';
    eventBadge.textContent = `${events.length} ${events.length === 1 ? 'event' : 'events'}`;
    metaRow.appendChild(eventBadge);

    if (fileName) {
        const subtitle = document.createElement('p');
        subtitle.className = 'saved-game-subtitle';
        subtitle.textContent = fileName;
        gameDetails.append(gameTitleRow, subtitle, metaRow);
    } else {
        gameDetails.append(gameTitleRow, metaRow);
    }

    if (onSelect) {
        gameDetails.classList.add('cursor-pointer');
        gameDetails.setAttribute('role', 'button');
        gameDetails.setAttribute('tabindex', '0');
        gameDetails.setAttribute('aria-label', `Review ${title}`);
        gameDetails.title = 'Open in Match Review';
        gameDetails.addEventListener('click', onSelect);
        gameDetails.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(e);
            }
        });
    }

    return gameDetails;
}

function tryShareXmlFile(xmlContent, fileName, title) {
    if (typeof navigator === 'undefined' || typeof File === 'undefined' || typeof navigator.canShare !== 'function') {
        return false;
    }
    try {
        const file = new File([xmlContent], fileName, { type: 'application/xml' });
        if (navigator.canShare({ files: [file] })) {
            navigator.share({
                files: [file],
                title,
                text: `Sportscode XML for ${title}`
            }).catch(err => {
                if (err && err.name !== 'AbortError') {
                    triggerXmlDownload(xmlContent, fileName);
                }
            });
            return true;
        }
    } catch {
        return false;
    }
    return false;
}

function triggerXmlDownload(xmlContent, fileName) {
    const blob = new Blob([xmlContent], { type: 'application/xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');

    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();

    setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }, 0);
}

function confirmExportWithIssues(invalidEvents) {
    if (invalidEvents.length === 0) return true;
    return window.confirm(
        `Warning: This game has ${invalidEvents.length} invalid event(s).\n` +
        `Invalid events may be missing required fields or have invalid data.\n` +
        `Do you want to proceed with the export?`
    );
}

function exportGameXmlWithPrompt(game, index) {
    if (!confirmExportWithIssues(getInvalidEvents(game))) return;

    const xmlContent = generateGameXml(game, index + 1);
    const title = game.teams || `game-${index + 1}`;
    const fileName = `${title.toLowerCase().replace(/\s+/g, '-')}.xml`;

    if (!tryShareXmlFile(xmlContent, fileName, title)) {
        triggerXmlDownload(xmlContent, fileName);
    }
}

function joinMenuGroups(groups) {
    const nonEmpty = groups.filter(group => group.length > 0);
    return nonEmpty.flatMap((group, idx) => (idx > 0 ? [{ divider: true }, ...group] : group));
}

function createGameCardActions(game, title, index, handlers) {
    const { onSelect, onMatchReport, onContinueCoding, onSequenceTrial, onViewLog, onAppendXml, onRename, onDelete } = handlers;
    const reviewButton = onSelect ? createButton({
        text: 'Review',
        type: 'secondary',
        icon: '<i class="fas fa-film" aria-hidden="true"></i>',
        className: 'saved-game-review',
        onClick: (e) => {
            e.stopPropagation();
            onSelect(e);
        }
    }) : null;

    const sequencesButton = onSequenceTrial ? createButton({
        text: 'Key Sequences',
        type: 'secondary',
        icon: '<i class="fas fa-route" aria-hidden="true"></i>',
        className: 'saved-game-sequences',
        onClick: (e) => {
            e.stopPropagation();
            onSequenceTrial(e);
        }
    }) : null;

    const openGroup = [
        onContinueCoding && { text: 'Continue coding', icon: 'fa-video', onClick: onContinueCoding },
        onMatchReport && { text: 'Match report', icon: 'fa-chart-pie', onClick: onMatchReport },
        onViewLog && { text: 'View log', icon: 'fa-list-ul', onClick: onViewLog }
    ].filter(Boolean);

    const dataGroup = [
        onAppendXml && { text: 'Import events…', icon: 'fa-file-import', onClick: onAppendXml },
        { text: 'Export events', icon: 'fa-file-export', onClick: () => exportGameXmlWithPrompt(game, index) }
    ].filter(Boolean);

    const manageGroup = [
        { text: 'Edit match', icon: 'fa-pen', onClick: onRename },
        { text: 'Delete', icon: 'fa-trash', onClick: onDelete, danger: true }
    ];

    const menu = createGameMenu(title, joinMenuGroups([openGroup, dataGroup, manageGroup]));

    const actions = document.createElement('div');
    actions.className = 'saved-game-actions';
    actions.append(...[reviewButton, sequencesButton, menu].filter(Boolean));
    return actions;
}

export const createGameCard = ({
    game,
    index,
    onDelete,
    onRename,
    onSelect,
    onMatchReport,
    onContinueCoding,
    onSequenceTrial,
    onViewLog,
    onAppendXml
}) => {
    const gameCard = document.createElement('div');
    gameCard.className = 'saved-game-card';

    const icon = createGameCardEmblem(game, onSelect);
    const title = resolveGameTitle(game, index);
    const gameDetails = createGameCardDetails(game, title, onSelect);
    const actions = createGameCardActions(game, title, index, {
        onSelect, onMatchReport, onContinueCoding, onSequenceTrial, onViewLog, onAppendXml, onRename, onDelete
    });

    gameCard.append(icon, gameDetails, actions);
    ensureInvalidEventsModal();
    return gameCard;
};
