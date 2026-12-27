/**
 * Renders attacking entry (A25E and CE) Counter vs Build-Up results
 * in a video-first workspace with a compact summary chip, 3-dropdown filters,
 * scannable 1-line sequence rows, and an Active Sequence Strip below the video.
 */

import { downloadCutlistFile } from '../../js/playlistCutlist.js';
import { createMediaPlayerCard } from '../../components/ui/mediaPlayerCard.js';
import { renderClipDetailPanel } from '../../components/ui/clipDetailPanel.js';
import { createListRow } from '../../components/ui/eventListPanel.js';
import { entryCodes, formatClock } from './copy.js';
import { buildSequenceCutlist } from './cutlist.js';
import { createFeedbackStore, openFeedbackModal, wireFeedbackHeader } from './feedback.js';

/**
 * @typedef {Object} FilterState
 * @property {string} team - 'all' or team name
 * @property {string} entryType - 'all', 'CE', or 'A25E'
 * @property {string} originType - 'all', 'Counter', or 'Build-Up'
 * @property {string} [activeEntryId]
 * @property {boolean} [statsOpen]
 */

/**
 * @param {HTMLElement} container
 * @param {{ name: string, timeSource: string, id?: string }} game
 * @param {{ entries: Array<object>, stats: object }} result
 * @param {{ mutated?: boolean, storage?: Storage, feedbackStore?: object, onSeek?: (seconds: number, entry: object) => void }} [meta]
 */
export function renderReport(container, game, result, meta = {}) {
    const doc = container.ownerDocument || document;
    const allEntries = result.entries || result.sequences || [];
    const teams = [...new Set(allEntries.map(e => e.team))].filter(Boolean);
    const feedbackStore = meta.feedbackStore || createFeedbackStore(meta.storage, game.id || game.name);

    const state = {
        team: 'all',
        entryType: 'all',
        originType: 'all',
        activeEntryId: allEntries[0]?.id || null,
        selectedIds: new Set(),
        selectMode: false,
        exportStatus: '',
        statsOpen: false
    };

    container.replaceChildren();

    const statsSlot = doc.getElementById('sequence-stats-slot');
    const inlineStatsSlot = statsSlot ? null : document.createElement('div');
    if (inlineStatsSlot) {
        inlineStatsSlot.className = 'relative mb-2.5 flex items-center justify-end';
        container.append(inlineStatsSlot);
    }

    // Two-column video-first workspace: Sequences Sidebar (left, 4 cols) + Video Theater & Strip (right, 8 cols)
    const workspace = document.createElement('div');
    workspace.className = 'grid grid-cols-1 lg:grid-cols-12 gap-4 items-start';

    const listCol = document.createElement('div');
    listCol.className = 'lg:col-span-4 surface border rounded-xl overflow-hidden flex flex-col min-w-0 order-2 lg:order-1';

    const listHeader = document.createElement('div');
    listHeader.className = 'px-3 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2';

    const filterBar = document.createElement('div');
    filterBar.className = 'px-3 py-2 border-b border-slate-100 bg-slate-50/70 grid grid-cols-3 gap-1.5';

    const listContainer = document.createElement('div');
    listContainer.id = 'sequence-list';
    listContainer.className = 'flex flex-col divide-y divide-slate-100 lg:max-h-[56vh] lg:overflow-y-auto';

    const listFooter = document.createElement('div');
    listFooter.id = 'sequence-export-bar';
    listFooter.className = 'px-3 py-2.5 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2';

    listCol.append(listHeader, filterBar, listContainer, listFooter);

    const videoCol = document.createElement('div');
    videoCol.className = 'lg:col-span-8 lg:sticky lg:top-2 z-10 flex flex-col gap-3 order-1 lg:order-2';

    const videoCard = createMediaPlayerCard({
        storage: meta.storage,
        storageKey: `sequence_spike_video_${game.id || game.name || 'default'}`,
        initialUrl: game.videoUrl || (game.metadata && game.metadata.videoUrl) || null,
        getActiveEntry: () => getActiveEntry(filterEntries(allEntries, state))
    });

    const activeStrip = document.createElement('div');
    activeStrip.id = 'active-sequence-strip';
    activeStrip.className = 'clip-detail-panel';

    videoCol.append(videoCard, activeStrip);
    workspace.append(listCol, videoCol);
    container.append(workspace);

    function getActiveEntry(filtered) {
        return filtered.find(e => e.id === state.activeEntryId)
            || allEntries.find(e => e.id === state.activeEntryId)
            || filtered[0]
            || null;
    }

    function update() {
        const filtered = filterEntries(allEntries, state);
        const activeEntry = getActiveEntry(filtered);

        renderStatsChip(statsSlot || inlineStatsSlot, teams, allEntries, state, update);
        renderListHeader(listHeader, filtered.length, allEntries.length, state, update);
        renderFilterDropdowns(filterBar, teams, allEntries, state, update);
        renderExportBar(listFooter, filtered, allEntries, state, {
            onExport: () => {
                const selectedIds = [...state.selectedIds];
                const cutlist = buildSequenceCutlist(game, allEntries, selectedIds.length
                    ? { selectedIds }
                    : {
                        filter: {
                            team: state.team,
                            entryType: state.entryType,
                            originType: state.originType
                        }
                    });
                if (!cutlist.clipCount) return;
                downloadCutlistFile(cutlist);
                state.exportStatus = cutlist.clipCount === 1
                    ? 'Exported 1 clip'
                    : `Exported ${cutlist.clipCount} clips`;
                update();
            },
            onClearExport: () => {
                state.selectedIds.clear();
                state.exportStatus = '';
                update();
            }
        });

        renderEntryList(listContainer, filtered, allEntries, state, {
            onSelect: (entry) => {
                state.activeEntryId = entry.id;
                update();
                videoCard.seekTo(entry.seekSeconds, entry);
                if (meta.onSeek) meta.onSeek(entry.seekSeconds, entry);
            },
            onToggleExport: (entry) => {
                if (state.selectedIds.has(entry.id)) state.selectedIds.delete(entry.id);
                else state.selectedIds.add(entry.id);
                state.exportStatus = '';
                update();
            },
            onResetFilters: () => {
                state.team = 'all';
                state.entryType = 'all';
                state.originType = 'all';
                update();
            }
        });

        renderActiveStrip(activeStrip, activeEntry, videoCard.videoEl, feedbackStore, {
            onDownload: (entry) => {
                const cutlist = buildSequenceCutlist(game, allEntries, { selectedIds: [entry.id] });
                if (!cutlist.clipCount) return;
                downloadCutlistFile(cutlist);
                state.exportStatus = 'Exported 1 clip';
                update();
            }
        });
    }

    feedbackStore.subscribe(update);
    wireFeedbackHeader(doc, feedbackStore, { gameLabel: game.name || 'Coded match' });
    update();
}

function filterEntries(allEntries, state) {
    return allEntries.filter(entry => {
        if (state.team !== 'all' && entry.team !== state.team) return false;
        if (state.entryType !== 'all' && entry.entryType !== state.entryType) return false;
        if (state.originType !== 'all' && entry.originType !== state.originType) return false;
        return true;
    });
}

function renderStatsChip(slot, teams, allEntries, state, onChange) {
    if (!slot) return;
    slot.replaceChildren();

    const team1 = teams[0] || 'Team 1';
    const team2 = teams[1] || 'Team 2';
    const t1 = allEntries.filter(e => e.team === team1);
    const t2 = allEntries.filter(e => e.team === team2);

    const ce1 = t1.filter(e => e.entryType === 'CE');
    const ce2 = t2.filter(e => e.entryType === 'CE');
    const a251 = t1.filter(e => e.entryType === 'A25E');
    const a252 = t2.filter(e => e.entryType === 'A25E');

    const totalCe = ce1.length + ce2.length;
    const totalA25 = a251.length + a252.length;

    const summaryText = teams.length > 1
        ? `CE ${ce1.length}–${ce2.length} · A25E ${a251.length}–${a252.length}`
        : `CE ${totalCe} · A25E ${totalA25}`;

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.id = 'sequence-stats-btn';
    toggleBtn.className = `btn btn-secondary btn-compact text-xs font-semibold min-h-[44px] sm:min-h-[34px] px-3 flex items-center gap-1.5 ${state.statsOpen ? 'ring-2 ring-blue-500' : ''}`;
    toggleBtn.setAttribute('aria-expanded', state.statsOpen ? 'true' : 'false');
    toggleBtn.innerHTML = `
        <i class="fas fa-chart-simple text-[11px] text-slate-500" aria-hidden="true"></i>
        <span>Stats</span>
        <span class="hidden md:inline text-slate-500 font-normal tabular-nums">· ${escapeHtml(summaryText)}</span>
        <i class="fas fa-chevron-${state.statsOpen ? 'up' : 'down'} text-[10px] text-slate-400" aria-hidden="true"></i>
    `;
    toggleBtn.addEventListener('click', () => {
        state.statsOpen = !state.statsOpen;
        onChange();
    });

    const panel = document.createElement('div');
    panel.id = 'sequence-stats-panel';
    panel.className = `${state.statsOpen ? '' : 'hidden '}absolute right-0 top-full mt-2 z-30 w-80 sm:w-96 surface border border-slate-200 rounded-xl shadow-xl p-3 flex flex-col gap-2.5`;
    panel.innerHTML = `
        ${scoreboardRowHtml(`Circle Entries (${totalCe})`, team1, team2, ce1, ce2)}
        ${scoreboardRowHtml(`25m Entries (${totalA25})`, team1, team2, a251, a252)}
    `;

    slot.append(toggleBtn, panel);
}

function scoreboardRowHtml(title, team1, team2, list1, list2) {
    const val1 = list1.length;
    const val2 = list2.length;
    const total = val1 + val2;
    const p1 = total ? Math.round((val1 / total) * 100) : 50;
    const p2 = total ? 100 - p1 : 50;
    const sub1 = `${list1.filter(e => e.originType === 'Counter').length}⚡ · ${list1.filter(e => e.originType === 'Build-Up').length}🛡️`;
    const sub2 = `${list2.filter(e => e.originType === 'Counter').length}⚡ · ${list2.filter(e => e.originType === 'Build-Up').length}🛡️`;

    return `
        <div class="p-2 rounded-lg bg-slate-50 border border-slate-100">
            <div class="text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">${escapeHtml(title)}</div>
            <div class="flex items-center justify-between gap-2">
                <div class="flex items-baseline gap-1.5 min-w-0">
                    <span class="text-xs font-semibold text-slate-700 truncate max-w-[85px]">${escapeHtml(team1)}</span>
                    <span class="text-lg font-black text-slate-900 tabular-nums">${val1}</span>
                    <span class="text-[10px] text-slate-500">${sub1}</span>
                </div>
                <div class="flex items-baseline gap-1.5 min-w-0 justify-end">
                    <span class="text-[10px] text-slate-500">${sub2}</span>
                    <span class="text-lg font-black text-slate-900 tabular-nums">${val2}</span>
                    <span class="text-xs font-semibold text-slate-700 truncate max-w-[85px]">${escapeHtml(team2)}</span>
                </div>
            </div>
            <div class="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden flex mt-1.5">
                <div class="bg-blue-600 h-full" style="width: ${p1}%"></div>
                <div class="bg-amber-500 h-full" style="width: ${p2}%"></div>
            </div>
        </div>
    `;
}

function renderListHeader(header, filteredCount, totalCount, state, onChange) {
    header.replaceChildren();
    const isFiltered = state.team !== 'all' || state.entryType !== 'all' || state.originType !== 'all';
    const countText = isFiltered ? `${filteredCount} / ${totalCount}` : `${totalCount}`;

    const left = document.createElement('div');
    left.className = 'flex items-center gap-2';
    left.innerHTML = `
        <span class="text-xs font-bold uppercase tracking-wider text-slate-700">Sequences</span>
        <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 tabular-nums">${countText}</span>
    `;
    header.append(left);

    const right = document.createElement('div');
    right.className = 'flex items-center gap-2.5';

    if (isFiltered) {
        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.id = 'header-reset-filters';
        clearBtn.className = 'text-xs text-brand hover:underline font-semibold';
        clearBtn.textContent = 'Clear filters';
        clearBtn.addEventListener('click', () => {
            state.team = 'all';
            state.entryType = 'all';
            state.originType = 'all';
            onChange();
        });
        right.append(clearBtn);
    }

    if (filteredCount > 0 || state.selectedIds.size > 0) {
        const selectBtn = document.createElement('button');
        selectBtn.type = 'button';
        selectBtn.id = 'toggle-select-mode';
        selectBtn.className = `text-xs font-semibold px-2 py-0.5 rounded border transition-colors ${state.selectMode ? 'bg-blue-50 text-blue-700 border-blue-200' : 'text-slate-600 border-slate-200 hover:bg-slate-50'}`;
        selectBtn.textContent = state.selectMode ? 'Done' : 'Select';
        selectBtn.addEventListener('click', () => {
            state.selectMode = !state.selectMode;
            onChange();
        });
        right.append(selectBtn);
    }

    header.append(right);
}

function renderFilterDropdowns(bar, teams, allEntries, state, onChange) {
    bar.replaceChildren();

    const teamOptions = [{ value: 'all', label: `Team: All` }];
    teams.forEach(t => teamOptions.push({ value: t, label: t }));

    const ceCount = allEntries.filter(e => (state.team === 'all' || e.team === state.team) && e.entryType === 'CE').length;
    const a25Count = allEntries.filter(e => (state.team === 'all' || e.team === state.team) && e.entryType === 'A25E').length;
    const entryOptions = [
        { value: 'all', label: 'Entry: All' },
        { value: 'CE', label: `CE (${ceCount})` },
        { value: 'A25E', label: `25m (${a25Count})` }
    ];

    const pool = allEntries.filter(e =>
        (state.team === 'all' || e.team === state.team) &&
        (state.entryType === 'all' || e.entryType === state.entryType)
    );
    const counterCount = pool.filter(e => e.originType === 'Counter').length;
    const buildUpCount = pool.filter(e => e.originType === 'Build-Up').length;
    const originOptions = [
        { value: 'all', label: 'Origin: All' },
        { value: 'Counter', label: `⚡ Counter (${counterCount})` },
        { value: 'Build-Up', label: `🛡️ Build-Up (${buildUpCount})` }
    ];

    bar.append(
        createFilterSelect('filter-team', 'Filter by team', teamOptions, state.team, (val) => { state.team = val; onChange(); }),
        createFilterSelect('filter-entry', 'Filter by entry type', entryOptions, state.entryType, (val) => { state.entryType = val; onChange(); }),
        createFilterSelect('filter-origin', 'Filter by origin', originOptions, state.originType, (val) => { state.originType = val; onChange(); })
    );
}

function createFilterSelect(id, ariaLabel, options, currentValue, onSelect) {
    const select = document.createElement('select');
    select.id = id;
    select.setAttribute('aria-label', ariaLabel);
    select.className = 'w-full min-h-[40px] sm:min-h-[34px] px-2 py-1 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 truncate';
    options.forEach(opt => {
        const optionEl = document.createElement('option');
        optionEl.value = opt.value;
        optionEl.textContent = opt.label;
        if (opt.value === currentValue) optionEl.selected = true;
        select.append(optionEl);
    });
    select.addEventListener('change', () => onSelect(select.value));
    return select;
}

function renderExportBar(footer, filtered, allEntries, state, options) {
    if (!footer) return;

    const selectedCount = allEntries.filter(e => state.selectedIds?.has(e.id)).length;
    if (!filtered.length && !selectedCount) {
        footer.classList.add('hidden');
        footer.replaceChildren();
        return;
    }

    footer.classList.remove('hidden');
    const exportLabel = selectedCount > 0
        ? `Export Selected (${selectedCount})`
        : `Export Clip Cutlist (${filtered.length})`;

    footer.innerHTML = `
        <button type="button" id="export-sequences-btn" class="btn btn-secondary btn-compact text-xs font-semibold min-h-[40px] sm:min-h-[34px] px-3 flex-1 justify-center flex items-center gap-1.5">
            <i class="fas fa-film text-[11px] text-slate-500" aria-hidden="true"></i>
            <span>${exportLabel}</span>
        </button>
        <button type="button" id="clear-sequence-selection" class="btn btn-ghost btn-compact text-xs min-h-[40px] sm:min-h-[34px]${selectedCount > 0 ? '' : ' hidden'}">Clear</button>
        <span id="sequence-export-status" class="sequence-export-status text-xs text-emerald-700 font-medium" role="status">${escapeHtml(state.exportStatus || '')}</span>
    `;
    footer.querySelector('#export-sequences-btn').addEventListener('click', () => {
        if (options.onExport) options.onExport();
    });
    footer.querySelector('#clear-sequence-selection').addEventListener('click', () => {
        if (options.onClearExport) options.onClearExport();
    });
}

function renderEntryList(container, filtered, allEntries, state, options) {
    container.replaceChildren();

    if (!filtered.length) {
        const empty = document.createElement('div');
        empty.className = 'text-center py-8 px-4 text-muted';
        if (allEntries.length) {
            empty.innerHTML = `
                <i class="fas fa-filter text-xl mb-2 opacity-40" aria-hidden="true"></i>
                <p class="text-sm font-medium text-slate-700">No matching entries</p>
                <p class="text-xs text-slate-500 mt-0.5 mb-3">Try adjusting or clearing the filters above.</p>
                <button type="button" id="reset-filters" class="btn btn-secondary btn-compact text-xs font-semibold">Clear filters</button>
            `;
            empty.querySelector('#reset-filters').addEventListener('click', () => {
                if (options.onResetFilters) options.onResetFilters();
            });
        } else {
            empty.innerHTML = `
                <p class="text-sm font-medium text-slate-700">No attacking entries</p>
                <p class="text-xs text-slate-500 mt-0.5">This match has no circle or 25m entries.</p>
            `;
        }
        container.append(empty);
        return;
    }

    filtered.forEach(entry => {
        const isSelected = entry.id === state.activeEntryId;
        const isExportSelected = Boolean(state.selectedIds?.has(entry.id));
        const isCounter = entry.originType === 'Counter';
        const clockText = entry.quarter ? `${entry.quarter} ${entry.matchClock}` : entry.matchClock;
        const includeLabel = `Include ${entry.team} ${entry.entryType} at ${clockText} in clip export`;

        const showCheckboxes = state.selectMode || state.selectedIds.size > 0;
        let toggleBtn = null;
        if (showCheckboxes) {
            toggleBtn = document.createElement('button');
            toggleBtn.type = 'button';
            toggleBtn.className = 'sequence-export-toggle flex-shrink-0 !w-[18px] !h-[18px] !min-w-[18px] !min-h-[18px]';
            toggleBtn.setAttribute('aria-pressed', isExportSelected ? 'true' : 'false');
            toggleBtn.setAttribute('aria-label', includeLabel);
            toggleBtn.innerHTML = '<i class="fas fa-check text-[10px]" aria-hidden="true"></i>';
            toggleBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (options.onToggleExport) options.onToggleExport(entry);
            });
        }

        const originBadge = document.createElement('span');
        originBadge.className = 'text-xs flex-shrink-0';
        originBadge.title = entry.originType;
        originBadge.setAttribute('aria-label', entry.originType);
        originBadge.innerHTML = isCounter
            ? '<span class="text-amber-500">⚡</span>'
            : '<span class="text-blue-600">🛡️</span>';

        const row = createListRow({
            timestamp: clockText,
            title: `${entry.team} ${entry.entryType}`,
            isActive: isSelected,
            className: 'entry-row',
            prefixNode: toggleBtn,
            trailingNodes: [originBadge],
            onSelect: () => {
                if (options.onSelect) options.onSelect(entry);
            }
        });
        container.append(row);
    });
}

function renderActiveStrip(strip, entry, videoEl, feedbackStore, options = {}) {
    if (!entry) {
        renderClipDetailPanel(strip, null);
        return;
    }

    const isCounter = entry.originType === 'Counter';
    const isFlagged = feedbackStore ? feedbackStore.has(entry.id) : false;
    const seekTime = formatClock(entry.seekSeconds * 1000);
    const eventSeconds = Math.round(entry.timeMs / 1000);
    const leadDiff = eventSeconds - entry.seekSeconds;
    const leadText = leadDiff > 0 ? `Starts ${seekTime} (-${leadDiff}s)` : `Starts ${seekTime}`;

    renderClipDetailPanel(strip, {
        title: `${entry.team} ${entry.entryType}`,
        badges: [{
            text: entry.originType,
            icon: isCounter ? '⚡' : '🛡️',
            tone: isCounter ? 'warning' : 'info'
        }],
        metaText: leadText,
        secondaryText: entry.reason,
        detailText: entryCodes(entry),
        actions: [
            {
                id: 'active-download-btn',
                label: 'Download',
                iconClass: 'fas fa-download',
                title: 'Download sequence clip cutlist',
                onClick: () => {
                    if (options.onDownload) options.onDownload(entry);
                }
            },
            {
                id: 'video-flag-btn',
                label: isFlagged ? 'Flagged' : 'Flag',
                iconClass: 'fas fa-flag',
                title: 'Flag this clip for review',
                className: isFlagged ? 'bg-amber-100 text-amber-900 border-amber-300' : '',
                onClick: () => {
                    if (feedbackStore) {
                        openFeedbackModal(strip.ownerDocument || document, entry, videoEl, feedbackStore);
                    }
                }
            }
        ]
    });
}

function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}
