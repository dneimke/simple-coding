/**
 * Shared compact event/sequence list row primitive
 * @module components/ui/eventListPanel
 */

/**
 * Creates a standardized compact 44px list row with active left-border highlight.
 * All text values are inserted via textContent to prevent XSS.
 *
 * @param {{
 *   timestamp: string,
 *   title: string,
 *   isActive?: boolean,
 *   className?: string,
 *   dataset?: Record<string, string>,
 *   prefixNode?: HTMLElement|null,
 *   trailingNodes?: Array<HTMLElement>,
 *   subtitleNode?: HTMLElement|null,
 *   onSelect?: () => void
 * }} options
 * @returns {HTMLDivElement}
 */
export function createListRow(options) {
    const row = document.createElement('div');
    const isActive = Boolean(options.isActive);
    row.className = `list-row ${isActive ? 'is-active' : ''} ${options.className || ''}`.trim();
    if (isActive) row.setAttribute('aria-current', 'true');

    if (options.dataset) {
        Object.entries(options.dataset).forEach(([k, v]) => {
            row.dataset[k] = String(v);
        });
    }

    const mainLine = document.createElement('div');
    mainLine.className = 'flex items-center justify-between gap-2 w-full min-w-0';

    const left = document.createElement('div');
    left.className = 'flex items-center gap-2.5 min-w-0 flex-1';

    if (options.prefixNode) {
        left.append(options.prefixNode);
    }

    const timeEl = document.createElement('span');
    timeEl.className = 'list-row-time tabular-nums flex-shrink-0';
    timeEl.textContent = options.timestamp || '';

    const titleEl = document.createElement('strong');
    titleEl.className = 'list-row-title truncate';
    titleEl.textContent = options.title || '';

    left.append(timeEl, titleEl);
    mainLine.append(left);

    if (Array.isArray(options.trailingNodes) && options.trailingNodes.length) {
        const right = document.createElement('div');
        right.className = 'flex items-center gap-1 flex-shrink-0';
        options.trailingNodes.forEach((node) => {
            if (node) right.append(node);
        });
        mainLine.append(right);
    }

    row.append(mainLine);

    if (options.subtitleNode) {
        row.append(options.subtitleNode);
    }

    if (options.onSelect) {
        row.addEventListener('click', (e) => {
            if (e.target.closest('.list-row-action, .timeline-event-action, .timeline-event-editor, .playlist-popover, .sequence-export-toggle')) {
                return;
            }
            options.onSelect(e);
        });
    }

    return row;
}
