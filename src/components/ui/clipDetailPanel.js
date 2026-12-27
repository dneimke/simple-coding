/**
 * Shared under-video active clip/event detail panel
 * @module components/ui/clipDetailPanel
 */

const BADGE_TONES = {
    warning: 'bg-amber-50 text-amber-800 border-amber-200',
    info: 'bg-blue-50 text-blue-800 border-blue-200',
    neutral: 'bg-slate-100 text-slate-700 border-slate-200',
    success: 'bg-emerald-50 text-emerald-800 border-emerald-200'
};

/**
 * Renders the active clip/event context & quick actions strip below the media card.
 * All text values are inserted via textContent to prevent XSS.
 *
 * @param {HTMLElement} container
 * @param {null | {
 *   title: string,
 *   emptyText?: string,
 *   badges?: Array<{ text: string, icon?: string, tone?: 'warning'|'info'|'neutral'|'success' }>,
 *   metaText?: string,
 *   secondaryText?: string,
 *   detailText?: string,
 *   actions?: Array<{ id?: string, label: string, iconClass?: string, title?: string, className?: string, onClick: () => void }>
 * }} config
 */
export function renderClipDetailPanel(container, config) {
    if (!container) return;
    container.replaceChildren();

    if (!config) {
        const empty = document.createElement('p');
        empty.className = 'text-xs text-slate-400';
        empty.textContent = 'Select an item to inspect its details and actions.';
        container.append(empty);
        return;
    }

    const headerRow = document.createElement('div');
    headerRow.className = 'flex flex-wrap items-center justify-between gap-2';

    const metaWrap = document.createElement('div');
    metaWrap.className = 'flex flex-wrap items-center gap-x-2 gap-y-1 text-xs min-w-0';

    const titleEl = document.createElement('strong');
    titleEl.className = 'text-slate-900 font-semibold';
    titleEl.textContent = config.title || '';
    metaWrap.append(titleEl);

    if (Array.isArray(config.badges)) {
        config.badges.forEach((b) => {
            if (!b || !b.text) return;
            const badge = document.createElement('span');
            const toneClass = BADGE_TONES[b.tone] || BADGE_TONES.neutral;
            badge.className = `px-1.5 py-0.5 rounded text-[11px] font-semibold border ${toneClass}`;
            badge.textContent = b.icon ? `${b.icon} ${b.text}` : b.text;
            metaWrap.append(badge);
        });
    }

    if (config.metaText) {
        const metaEl = document.createElement('span');
        metaEl.className = 'text-slate-500 tabular-nums';
        metaEl.textContent = config.metaText;
        metaWrap.append(metaEl);
    }

    if (config.secondaryText) {
        const secEl = document.createElement('span');
        secEl.className = 'text-slate-400 hidden sm:inline';
        secEl.textContent = `· ${config.secondaryText}`;
        metaWrap.append(secEl);
    }

    headerRow.append(metaWrap);

    if (Array.isArray(config.actions) && config.actions.length) {
        const actionsWrap = document.createElement('div');
        actionsWrap.className = 'flex items-center gap-1.5 flex-shrink-0';
        config.actions.forEach((act) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            if (act.id) btn.id = act.id;
            btn.className = `btn btn-secondary btn-compact px-2.5 text-xs flex items-center gap-1 ${act.className || ''}`.trim();
            if (act.title) btn.title = act.title;
            if (act.iconClass) {
                const icon = document.createElement('i');
                icon.className = `${act.iconClass} text-[11px]`;
                icon.setAttribute('aria-hidden', 'true');
                btn.append(icon);
            }
            const span = document.createElement('span');
            span.textContent = act.label;
            btn.append(span);
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (act.onClick) act.onClick();
            });
            actionsWrap.append(btn);
        });
        headerRow.append(actionsWrap);
    }

    container.append(headerRow);

    if (config.detailText) {
        const detailRow = document.createElement('div');
        detailRow.className = 'font-mono text-[11px] text-slate-700 bg-slate-100 px-2.5 py-1.5 rounded-md truncate';
        detailRow.textContent = config.detailText;
        container.append(detailRow);
    }
}
