import { formatTime } from '../utils/formatUtils.js';
import { getDerivedLabels, getCounterAttackSplitSeconds } from '../utils/eventAnalysisUtils.js';

function createOriginBadge(event, allEvents) {
    const derived = getDerivedLabels(event, allEvents);
    const origin = derived.find(d => d.group === 'Origin')?.text;
    if (!origin) return null;

    const badge = document.createElement('span');
    badge.dataset.originBadge = origin.toLowerCase();

    if (origin === 'Counter') {
        const splitSec = getCounterAttackSplitSeconds(event, allEvents);
        badge.className = 'shrink-0 px-2 py-0.5 text-xs font-bold rounded-full bg-amber-100 text-amber-900 border border-amber-300';
        badge.textContent = splitSec ? `⚡ Counter · ${splitSec}s` : '⚡ Counter';
        return badge;
    }

    if (event?.zone || event?.team) {
        badge.className = 'shrink-0 px-2 py-0.5 text-xs font-medium rounded-full bg-slate-100 text-slate-600 border border-slate-200';
        badge.textContent = 'Build-Up';
        return badge;
    }

    return null;
}

function extractLabelSummary(labels) {
    if (!Array.isArray(labels)) return '';
    return labels.map(l => (l && l.text) || '').filter(Boolean).join(' · ');
}

function formatZoneSuffix(base, zone) {
    if (!zone) return '';
    const trimmed = String(zone).trim();
    if (!trimmed || base.endsWith(trimmed)) return '';
    return ` (Zone ${trimmed})`;
}

function formatRecentEventDisplay(event) {
    if (!event) return '';
    const base = String(event.event || '');
    const labelText = extractLabelSummary(event.labels);
    const withLabels = labelText ? `${base} — ${labelText}` : base;
    return `${withLabels}${formatZoneSuffix(base, event.zone)}`;
}

/**
 * Render the most recent events, newest first, each with a Delete button
 * @param {HTMLElement} container - Element to render into
 * @param {Array<{event: string, timeMs: number}>} events - Logged events in capture order
 * @param {Object} [options]
 * @param {number} [options.limit=10] - Maximum number of rows
 */
export function renderRecentEvents(container, events, { limit = 10 } = {}) {
    container.innerHTML = '';

    if (!events || events.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'text-gray-500 text-center';
        empty.textContent = 'No events recorded yet.';
        container.appendChild(empty);
        return;
    }

    const list = document.createElement('ul');
    list.className = 'recent-events divide-y divide-gray-200 bg-white rounded border border-gray-200';

    const firstIndex = Math.max(0, events.length - limit);
    for (let index = events.length - 1; index >= firstIndex; index--) {
        const event = events[index];

        const row = document.createElement('li');
        row.className = 'flex items-center gap-2.5 px-3 py-2.5';

        const time = document.createElement('span');
        time.className = 'font-mono text-xs sm:text-sm text-gray-500 w-11 sm:w-14 shrink-0';
        time.textContent = formatTime(event.timeMs);

        const name = document.createElement('span');
        name.className = 'flex-1 min-w-0 text-sm sm:text-base font-semibold text-gray-900 leading-snug';
        name.textContent = formatRecentEventDisplay(event);

        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'shrink-0 px-2.5 py-1 text-xs sm:text-sm font-semibold text-red-700 border border-red-200 rounded-md hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-500';
        remove.dataset.deleteIndex = String(index);
        remove.setAttribute('aria-label', `Delete ${event.event} at ${formatTime(event.timeMs)}`);
        remove.textContent = 'Delete';

        const originBadge = createOriginBadge(event, events);
        if (originBadge) {
            row.append(time, name, originBadge, remove);
        } else {
            row.append(time, name, remove);
        }
        list.appendChild(row);
    }
    container.appendChild(list);

    if (events.length > limit) {
        const note = document.createElement('p');
        note.className = 'mt-2 text-xs text-gray-500 text-center';
        note.textContent = `Showing the last ${limit} of ${events.length} events.`;
        container.appendChild(note);
    }
}
