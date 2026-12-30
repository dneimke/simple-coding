/**
 * Card UI components
 * @module components/ui/card
 */
import { createButton, createIconButton } from './button.js';
import { generateGameXml, getInvalidEvents } from '../../utils/xmlUtils.js';
import { calculateNextMenuIndex } from '../../utils/domUtils.js';
import { detectCodingFormat, parseMatchDisplayInfo } from '../../utils/gameUtils.js';

function formatTeamMonogram(displayTitle) {
    const text = String(displayTitle || '').trim();
    const vsMatch = text.match(/^(.+?)\s+vs\s+(.+)$/i);
    if (vsMatch) {
        const c1 = vsMatch[1].replace(/[^A-Za-z0-9]/g, '').charAt(0);
        const c2 = vsMatch[2].replace(/[^A-Za-z0-9]/g, '').charAt(0);
        if (c1 && c2) return `${c1}${c2}`.toUpperCase();
    }
    const alnum = text.replace(/[^A-Za-z0-9]/g, '');
    return (alnum.slice(0, 2) || 'ML').toUpperCase();
}

const CODING_FORMAT_BADGES = {
    'full-zones': {
        text: 'Full zones',
        className: 'saved-game-pill',
        tooltip: 'Includes pitch zone locations for sequence analysis'
    },
    'basic-tags': {
        text: 'Basic tags',
        className: 'saved-game-pill',
        tooltip: 'Match events only—no pitch zone coordinates'
    },
    'partially-mapped': {
        text: 'Partially mapped',
        className: 'saved-game-pill saved-game-pill-warning',
        tooltip: 'Some custom event labels from another tool are unmapped'
    },
    external: {
        text: 'External format',
        className: 'saved-game-pill saved-game-pill-warning',
        tooltip: 'Custom event labels from another tool'
    }
};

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

        const { text, subtitle, disabled, onClick, danger, icon } = entry;
        const item = document.createElement('button');
        item.type = 'button';
        item.className = danger ? 'saved-game-menu-item saved-game-menu-item-danger' : 'saved-game-menu-item';
        item.setAttribute('role', 'menuitem');
        if (subtitle) {
            const textWrap = document.createElement('span');
            textWrap.className = 'saved-game-menu-text';
            const labelEl = document.createElement('span');
            labelEl.textContent = text;
            const subEl = document.createElement('span');
            subEl.className = 'saved-game-menu-subtitle';
            subEl.textContent = subtitle;
            textWrap.append(labelEl, subEl);
            item.append(textWrap);
        } else {
            item.textContent = text;
        }
        if (icon) {
            const mark = document.createElement('i');
            mark.className = `fas ${icon} saved-game-menu-icon`;
            mark.setAttribute('aria-hidden', 'true');
            if (item.insertBefore) item.insertBefore(mark, item.firstChild);
            else item.append(mark);
        }
        if (disabled) {
            item.disabled = true;
            item.setAttribute('aria-disabled', 'true');
            item.classList.add('saved-game-menu-item-disabled');
            item.onclick = (e) => e.stopPropagation();
        } else {
            item.onclick = (e) => {
                e.stopPropagation();
                closeGameMenu();
                onClick(e);
            };
        }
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

function createGameCardEmblem(game, displayTitle, onSelect) {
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
        const monogram = document.createElement('span');
        monogram.className = 'saved-game-fallback-mark saved-game-monogram';
        monogram.textContent = formatTeamMonogram(displayTitle);
        icon.appendChild(monogram);
    }

    if (onSelect) {
        icon.classList.add('cursor-pointer');
        icon.addEventListener('click', onSelect);
    }
    return icon;
}

function createGameCardDetails(game, displayInfo, formatInfo, onSelect) {
    const { title, competition } = displayInfo;
    const codingFormat = formatInfo.format;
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

    if (competition) {
        const compPill = document.createElement('span');
        compPill.className = 'saved-game-comp-pill';
        compPill.textContent = competition;
        metaRow.appendChild(compPill);
    }

    const badgeInfo = CODING_FORMAT_BADGES[codingFormat];
    if (badgeInfo) {
        const modePill = document.createElement('span');
        modePill.className = badgeInfo.className;
        modePill.textContent = badgeInfo.text;
        modePill.title = codingFormat === 'partially-mapped'
            ? `${formatInfo.recognizedCount} of ${formatInfo.totalCount} events recognized`
            : badgeInfo.tooltip;
        metaRow.appendChild(modePill);
    }

    const eventCountText = `${events.length} ${events.length === 1 ? 'event' : 'events'}`;
    const metaText = document.createElement('span');
    metaText.className = 'saved-game-meta-text';
    if (hasValidDate) {
        const dateStr = parsedDate.toLocaleString(undefined, {
            dateStyle: 'medium',
            timeStyle: 'short'
        });
        metaText.textContent = `${dateStr} · ${eventCountText}`;
    } else {
        metaText.textContent = eventCountText;
    }
    metaRow.appendChild(metaText);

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

function createMappingPopoverHeader(text, onClose) {
    const header = document.createElement('div');
    header.className = 'saved-game-mapping-header';

    const titleEl = document.createElement('span');
    titleEl.className = 'saved-game-mapping-title';
    titleEl.textContent = text;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'saved-game-mapping-close';
    closeBtn.setAttribute('aria-label', 'Dismiss');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        onClose();
    });
    header.append(titleEl, closeBtn);
    return header;
}

function createUnmappedChips(preview) {
    const labels = Array.isArray(preview.unmappedLabels) ? preview.unmappedLabels : [];
    if (labels.length === 0) return null;

    const chips = document.createElement('div');
    chips.className = 'saved-game-mapping-chips';
    labels.forEach((label) => {
        const chip = document.createElement('span');
        chip.className = 'saved-game-mapping-chip';
        chip.textContent = String(label);
        chips.appendChild(chip);
    });

    const totalTypes = Number.isFinite(preview.totalUnmappedTypes) ? preview.totalUnmappedTypes : labels.length;
    const moreCount = totalTypes - labels.length;
    if (moreCount > 0) {
        const moreChip = document.createElement('span');
        moreChip.className = 'saved-game-mapping-chip saved-game-mapping-chip-more';
        moreChip.textContent = `+${moreCount} more`;
        chips.appendChild(moreChip);
    }
    return chips;
}

function buildInitialMappingNodes(game, index, formatInfo, { onAutoConvert, onPreviewConvert, onConfirmNeeded, onClose }) {
    const isPartiallyMapped = formatInfo.format === 'partially-mapped';
    const titleText = isPartiallyMapped
        ? `${formatInfo.recognizedCount} of ${formatInfo.totalCount} events recognized`
        : 'Needs event mapping';
    const header = createMappingPopoverHeader(titleText, onClose);

    const whyEl = document.createElement('p');
    whyEl.className = 'saved-game-mapping-why';
    if (isPartiallyMapped) {
        const unmapped = Math.max(0, formatInfo.totalCount - formatInfo.recognizedCount);
        whyEl.textContent = `${unmapped} custom ${unmapped === 1 ? 'label' : 'labels'} from another tool won't appear in Key Sequences or Match report.`;
    } else if (formatInfo.recognizedCount > 0) {
        whyEl.textContent = `Only ${formatInfo.recognizedCount} of ${formatInfo.totalCount} events recognized. This file mostly uses custom labels from another tool, so Matchlib can't detect circle entries or counter-attacks yet.`;
    } else {
        whyEl.textContent = "This file uses custom event labels from another tool, so Matchlib can't detect circle entries or counter-attacks yet.";
    }

    const howEl = document.createElement('p');
    howEl.className = 'saved-game-mapping-how';
    howEl.textContent = isPartiallyMapped
        ? "Run Matchlib's built-in converter to align the remaining labels, or open Key Sequences and Match report with the recognized events."
        : "Try running Matchlib's built-in converter to align your labels, or re-import with Matchlib event labels.";

    const footer = document.createElement('div');
    footer.className = 'saved-game-mapping-footer';

    if (onAutoConvert) {
        const convertBtn = createButton({
            text: 'Auto-Convert Events',
            type: 'primary',
            className: 'saved-game-autoconvert-btn',
            onClick: (e) => {
                e.stopPropagation();
                if (onPreviewConvert) {
                    const preview = onPreviewConvert(game, index);
                    if (preview && preview.converted && preview.droppedCount > 0) {
                        onConfirmNeeded(preview);
                        return;
                    }
                }
                onAutoConvert(game, index);
            }
        });
        footer.appendChild(convertBtn);
    }

    const helperText = document.createElement('span');
    helperText.className = 'saved-game-mapping-helper';
    helperText.textContent = 'Matches common export labels automatically';
    footer.appendChild(helperText);

    return [header, whyEl, howEl, footer];
}

function buildConfirmMappingNodes(game, index, preview, { onAutoConvert, onCancel, onClose }) {
    const dropped = preview.droppedCount;
    const mapped = preview.mappedCount;
    const original = preview.originalCount;
    const droppedWord = dropped === 1 ? 'event' : 'events';
    const mappedWord = mapped === 1 ? 'Event' : 'Events';

    const header = createMappingPopoverHeader(`Remove ${dropped} unmapped ${droppedWord}?`, onClose);

    const summaryEl = document.createElement('p');
    summaryEl.className = 'saved-game-mapping-why';
    summaryEl.textContent = `Converts ${mapped} of ${original} events. ${dropped} custom ${droppedWord} can't be mapped and will be removed.`;

    const chipsEl = createUnmappedChips(preview);

    const restoreEl = document.createElement('p');
    restoreEl.className = 'saved-game-mapping-how';
    restoreEl.textContent = 'Originals are kept in ⋮ → Restore original events.';

    const footer = document.createElement('div');
    footer.className = 'saved-game-mapping-footer';

    const cancelBtn = createButton({
        text: 'Cancel',
        type: 'secondary',
        className: 'saved-game-convert-cancel-btn',
        onClick: (e) => {
            e.stopPropagation();
            onCancel();
        }
    });

    const confirmBtn = createButton({
        text: `Convert ${mapped} ${mappedWord}`,
        type: 'primary',
        className: 'saved-game-convert-confirm-btn',
        onClick: (e) => {
            e.stopPropagation();
            onAutoConvert(game, index);
        }
    });

    footer.append(cancelBtn, confirmBtn);
    return [header, summaryEl, chipsEl, restoreEl, footer].filter(Boolean);
}

function createMappingPopover(game, index, formatInfo, onAutoConvert, onPreviewConvert, onClose) {
    const isPartiallyMapped = formatInfo.format === 'partially-mapped';
    const popover = document.createElement('div');
    popover.className = 'saved-game-mapping-popover hidden';
    popover.setAttribute('role', 'dialog');
    popover.setAttribute('aria-label', isPartiallyMapped ? 'Partially mapped events' : 'Needs event mapping');

    const renderInitial = () => {
        popover.setAttribute('aria-label', isPartiallyMapped ? 'Partially mapped events' : 'Needs event mapping');
        popover.replaceChildren(...buildInitialMappingNodes(game, index, formatInfo, {
            onAutoConvert,
            onPreviewConvert,
            onConfirmNeeded: renderConfirm,
            onClose
        }));
    };

    const renderConfirm = (preview) => {
        popover.setAttribute('aria-label', 'Confirm event conversion');
        popover.replaceChildren(...buildConfirmMappingNodes(game, index, preview, {
            onAutoConvert,
            onCancel: renderInitial,
            onClose
        }));
    };

    renderInitial();
    popover._resetMappingPopover = renderInitial;
    return popover;
}

function createConversionNotice(notice, onDismiss) {
    if (!notice || !notice.text) return null;
    const bar = document.createElement('div');
    bar.className = 'saved-game-conversion-notice';
    bar.setAttribute('role', 'status');

    const textWrap = document.createElement('span');
    textWrap.className = 'saved-game-conversion-notice-text';

    const icon = document.createElement('i');
    icon.className = 'fas fa-circle-check';
    icon.setAttribute('aria-hidden', 'true');

    const msg = document.createElement('span');
    msg.textContent = notice.text;
    textWrap.append(icon, msg);

    const dismissBtn = document.createElement('button');
    dismissBtn.type = 'button';
    dismissBtn.className = 'saved-game-conversion-notice-close';
    dismissBtn.setAttribute('aria-label', 'Dismiss conversion result');
    dismissBtn.textContent = '✕';
    dismissBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        bar.remove();
        if (onDismiss) onDismiss();
    });

    bar.append(textWrap, dismissBtn);
    return bar;
}

function createSequencesControl(game, index, formatInfo, onSequenceTrial, onAutoConvert, onPreviewConvert) {
    if (!onSequenceTrial) return { sequencesControl: null, mappingPopover: null };

    const isExternal = formatInfo.format === 'external';
    const isPartiallyMapped = formatInfo.format === 'partially-mapped';
    if (!isExternal && !isPartiallyMapped) {
        const sequencesControl = createButton({
            text: 'Key Sequences',
            type: 'secondary',
            icon: '<i class="fas fa-route" aria-hidden="true"></i>',
            className: 'saved-game-sequences',
            onClick: (e) => {
                e.stopPropagation();
                onSequenceTrial(e);
            }
        });
        return { sequencesControl, mappingPopover: null };
    }

    const group = document.createElement('div');
    group.className = 'saved-game-sequences-group';

    const seqBtn = createButton({
        text: 'Key Sequences',
        type: 'secondary',
        icon: '<i class="fas fa-route" aria-hidden="true"></i>',
        className: isExternal ? 'saved-game-sequences saved-game-sequences-disabled' : 'saved-game-sequences',
        onClick: (e) => {
            e.stopPropagation();
            if (!isExternal) onSequenceTrial(e);
        }
    });
    if (isExternal) {
        seqBtn.disabled = true;
        seqBtn.setAttribute('aria-disabled', 'true');
    }

    const infoBtn = document.createElement('button');
    infoBtn.type = 'button';
    infoBtn.className = 'btn btn-secondary saved-game-info-btn';
    const infoLabel = isExternal ? 'Why Key Sequences is unavailable' : 'View event mapping coverage';
    infoBtn.setAttribute('aria-label', infoLabel);
    infoBtn.setAttribute('aria-expanded', 'false');
    infoBtn.title = infoLabel;
    infoBtn.innerHTML = '<i class="fas fa-circle-info" aria-hidden="true"></i>';

    let mappingPopover = null;
    const togglePopover = (forceOpen) => {
        if (!mappingPopover) return;
        const willOpen = typeof forceOpen === 'boolean' ? forceOpen : mappingPopover.classList.contains('hidden');
        mappingPopover.classList.toggle('hidden', !willOpen);
        if (!willOpen && typeof mappingPopover._resetMappingPopover === 'function') {
            mappingPopover._resetMappingPopover();
        }
        infoBtn.setAttribute('aria-expanded', String(willOpen));
    };

    mappingPopover = createMappingPopover(game, index, formatInfo, onAutoConvert, onPreviewConvert, () => togglePopover(false));
    infoBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        togglePopover();
    });

    group.append(seqBtn, infoBtn);
    return { sequencesControl: group, mappingPopover };
}

function createGameCardActions(game, title, index, formatInfo, handlers) {
    const {
        onSelect, onMatchReport, onContinueCoding, onSequenceTrial,
        onViewLog, onAppendXml, onAutoConvert, onPreviewConvert, onRestoreOriginal, onRename, onDelete
    } = handlers;
    const isExternal = formatInfo.format === 'external';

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

    const { sequencesControl, mappingPopover } = createSequencesControl(
        game, index, formatInfo, onSequenceTrial, onAutoConvert, onPreviewConvert
    );

    const openGroup = [
        onContinueCoding && { text: 'Continue coding', icon: 'fa-video', onClick: onContinueCoding },
        onMatchReport && (isExternal
            ? {
                text: 'Match report',
                subtitle: 'Requires Matchlib event format',
                icon: 'fa-chart-pie',
                disabled: true
            }
            : { text: 'Match report', icon: 'fa-chart-pie', onClick: onMatchReport }),
        onViewLog && { text: 'View log', icon: 'fa-list-ul', onClick: onViewLog }
    ].filter(Boolean);

    const hasOriginalEvents = Array.isArray(game?.metadata?.originalEvents);
    const dataGroup = [
        onAppendXml && { text: 'Import events…', icon: 'fa-file-import', onClick: onAppendXml },
        hasOriginalEvents && onRestoreOriginal && {
            text: 'Restore original events',
            icon: 'fa-rotate-left',
            onClick: () => onRestoreOriginal(game, index)
        },
        { text: 'Export events', icon: 'fa-file-export', onClick: () => exportGameXmlWithPrompt(game, index) }
    ].filter(Boolean);

    const manageGroup = [
        { text: 'Edit match', icon: 'fa-pen', onClick: onRename },
        { text: 'Delete', icon: 'fa-trash', onClick: onDelete, danger: true }
    ];

    const menu = createGameMenu(title, joinMenuGroups([openGroup, dataGroup, manageGroup]));

    const actions = document.createElement('div');
    actions.className = 'saved-game-actions';
    actions.append(...[reviewButton, sequencesControl, menu].filter(Boolean));
    return { actions, mappingPopover };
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
    onAppendXml,
    onAutoConvert,
    onPreviewConvert = null,
    onRestoreOriginal,
    conversionNotice = null,
    onDismissConversionNotice = null
}) => {
    const gameCard = document.createElement('div');
    gameCard.className = 'saved-game-card';

    const displayInfo = parseMatchDisplayInfo(game, index);
    const icon = createGameCardEmblem(game, displayInfo.title, onSelect);
    const formatInfo = detectCodingFormat(game);
    const gameDetails = createGameCardDetails(game, displayInfo, formatInfo, onSelect);
    const { actions, mappingPopover } = createGameCardActions(game, displayInfo.title, index, formatInfo, {
        onSelect, onMatchReport, onContinueCoding, onSequenceTrial,
        onViewLog, onAppendXml, onAutoConvert, onPreviewConvert, onRestoreOriginal, onRename, onDelete
    });
    const noticeEl = createConversionNotice(conversionNotice, onDismissConversionNotice);

    gameCard.append(...[icon, gameDetails, actions, noticeEl, mappingPopover].filter(Boolean));
    ensureInvalidEventsModal();
    return gameCard;
};
