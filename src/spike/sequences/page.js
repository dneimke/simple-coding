/**
 * Wires the sequence spike page. Capture and review do not load this module.
 */

import { setupMobileMenu } from '../../utils/domUtils.js';
import { detectCodingFormat } from '../../utils/gameUtils.js';
import { analyseGameText, gameLabel, readSavedGames } from './games.js';
import { renderReport } from './render.js';

/**
 * @param {Document} doc
 * @param {{ storage?: Storage, fetchSample?: () => Promise<string> }} [options]
 */
export function mountSequenceSpike(doc, options = {}) {
    setupMobileMenu(doc.getElementById('mobileMenuButton'), doc.getElementById('mainMenu'));

    const storage = options.storage || window.localStorage;
    const savedRoot = doc.getElementById('saved-games');
    const status = doc.getElementById('status');
    const report = doc.getElementById('report');
    const fileInput = doc.getElementById('file-input');
    const matchDetails = doc.getElementById('match-selector-details');
    const matchTitle = doc.getElementById('match-selector-title');
    const currentMatchBadge = doc.getElementById('current-match-badge');
    const matchesModal = doc.getElementById('matches-modal');

    let currentLoadedGame = null;

    const fetchSample = options.fetchSample || (() => fetch('fixture.json').then(response => {
        if (!response.ok) throw new Error('Sample match is unavailable.');
        return response.text();
    }));

    function showStatus(message) {
        if (status) status.textContent = message;
    }

    function showAnalysis(analysed, label) {
        currentLoadedGame = label;
        showStatus(label);
        if (currentMatchBadge) currentMatchBadge.textContent = label;
        if (matchTitle) matchTitle.textContent = `Match: ${label}`;
        if (matchDetails) matchDetails.open = false;
        if (matchesModal) matchesModal.classList.add('hidden');
        renderPartialMappingBanner(doc, report, analysed.game);
        renderReport(report, analysed.game, analysed.result, { mutated: analysed.mutated, storage });
    }

    function showFailure(message) {
        showStatus(message);
        report.replaceChildren();
    }

    function showText(text, label) {
        try {
            showAnalysis(analyseGameText(text), label);
        } catch {
            showFailure('This file is not a coded match.');
        }
    }

    paintSavedGames(doc, savedRoot, readSavedGames(storage), showText);
    wireFileInput(doc, fileInput, showText, showFailure);
    wireSample(doc, fetchSample, showText, showStatus, showFailure);
    wireMatchesModal(doc);

    if (openSavedGame(readSavedGames(storage), requestedGameId(options), {
        showText,
        showMissing: () => {
            showStatus('That match is not saved in this browser.');
            if (currentMatchBadge) currentMatchBadge.textContent = '';
            if (report) report.replaceChildren();
            if (matchesModal) matchesModal.classList.remove('hidden');
        }
    })) return;

    // Immediate sample load on first visit so coaches arrive directly to an active workspace
    if (options.autoLoad !== false) {
        fetchSample().then(text => {
            if (!currentLoadedGame) {
                showText(text, 'Sample match');
            }
        }).catch(() => {});
    }
}

function renderPartialMappingBanner(doc, reportEl, game) {
    let banner = doc.getElementById('partial-mapping-banner');
    if (!banner && reportEl?.parentNode) {
        banner = doc.createElement('div');
        banner.id = 'partial-mapping-banner';
        banner.className = 'partial-mapping-banner hidden';
        banner.setAttribute('role', 'status');
        reportEl.parentNode.insertBefore(banner, reportEl);
    }
    if (!banner) return;

    const info = detectCodingFormat(game);
    if (info.format !== 'partially-mapped') {
        banner.classList.add('hidden');
        banner.replaceChildren();
        return;
    }

    const unmapped = Math.max(0, info.totalCount - info.recognizedCount);
    const labelWord = unmapped === 1 ? "label wasn't" : "labels weren't";

    const textEl = doc.createElement('span');
    textEl.className = 'partial-mapping-banner-text';
    textEl.textContent = `Based on ${info.recognizedCount} of ${info.totalCount} events — ${unmapped} custom ${labelWord} mapped.`;

    const closeBtn = doc.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'partial-mapping-banner-close';
    closeBtn.setAttribute('aria-label', 'Dismiss notice');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => {
        banner.classList.add('hidden');
    });

    banner.replaceChildren(textEl, closeBtn);
    banner.classList.remove('hidden');
}

function openSavedGame(games, gameId, { showText, showMissing }) {
    if (!gameId) return false;
    const saved = games.find(game => game && game.id === gameId);
    if (saved) showText(JSON.stringify(saved), gameLabel(saved));
    else showMissing();
    return true;
}

function requestedGameId(options) {
    if (Object.prototype.hasOwnProperty.call(options, 'gameId')) {
        return options.gameId ? String(options.gameId) : '';
    }
    try {
        return new URLSearchParams(window.location.search).get('game') || '';
    } catch {
        return '';
    }
}

const root = typeof document !== 'undefined' ? document.getElementById('sequence-spike') : null;
if (root) mountSequenceSpike(document);

function paintSavedGames(doc, savedRoot, games, showText) {
    if (!savedRoot) return;
    savedRoot.replaceChildren();
    if (!games.length) {
        const empty = doc.createElement('p');
        empty.className = 'help-text text-xs text-slate-400 py-1 text-center';
        empty.textContent = 'No other matches saved in this browser yet.';
        savedRoot.append(empty);
        return;
    }
    for (const game of games) {
        const button = doc.createElement('button');
        button.type = 'button';
        button.className = 'btn btn-secondary text-left flex justify-between items-center px-3 py-2 text-xs hover:border-slate-400';
        const label = gameLabel(game);
        button.innerHTML = `
            <span class="font-semibold text-slate-800 truncate mr-2">${label}</span>
            <span class="text-[11px] text-brand flex-shrink-0 font-medium">Open →</span>
        `;
        button.addEventListener('click', () => showText(JSON.stringify(game), label));
        savedRoot.append(button);
    }
}

function wireFileInput(doc, fileInput, showText, showFailure) {
    const uploadBtn = doc.getElementById('upload-button');
    if (uploadBtn && fileInput) {
        uploadBtn.addEventListener('click', () => fileInput.click());
        fileInput.addEventListener('change', () => readChosenFile(fileInput, showText, showFailure));
    }
}

function readChosenFile(fileInput, showText, showFailure) {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => showText(String(reader.result || ''), file.name);
    reader.onerror = () => showFailure('That file could not be read.');
    reader.readAsText(file);
}

function wireSample(doc, fetchSample, showText, showStatus, showFailure) {
    const sampleBtn = doc.getElementById('sample-button');
    if (sampleBtn) {
        sampleBtn.addEventListener('click', () => {
            showStatus('Opening the sample…');
            fetchSample().then(text => showText(text, 'Sample match')).catch(() => {
                showFailure('The sample match could not be opened.');
            });
        });
    }
}

function wireMatchesModal(doc) {
    const modal = doc.getElementById('matches-modal');
    const openBtn = doc.getElementById('matches-button');
    const closeBtn = doc.getElementById('close-matches-modal');
    if (!modal || !openBtn) return;

    openBtn.addEventListener('click', () => modal.classList.remove('hidden'));
    if (closeBtn) closeBtn.addEventListener('click', () => modal.classList.add('hidden'));

    modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.classList.add('hidden');
    });

    doc.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
            modal.classList.add('hidden');
        }
    });
}
