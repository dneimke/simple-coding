// Game data utility functions
import { formatTime } from './formatUtils.js';

const KNOWN_ACRONYMS = new Set([
    'HCM', 'H1M', 'H1W', 'PLM', 'NSW', 'QLD', 'VIC', 'WA', 'SA', 'TAS', 'ACT', 'NT',
    'U18', 'U21', 'U23', 'AUS', 'NZL', 'ARG', 'GBR', 'NED', 'GER', 'BEL', 'IND', 'ESP', 'MAS', 'KOR', 'RSA', 'USA', 'CAN'
]);

const ZONAL_EVENT_RE = /\b(?:BS[1-4]|BW[1-4])\b/i;
const ZONAL_LABEL_RE = /\b(?:D25|D30|D50|A50|A25|Zone\s*[1-4])\b/i;
const POSSESSION_EVENT_RE = /(?:^|[\s_])(?:BS[1-4]?|BW[1-4]?)(?:$|[\s_])/i;
const CANONICAL_EVENT_RE = /(?:^|[\s_])(?:BS[1-4]?|BW[1-4]?|A25E|CE|SHOT|PC|PS|GOAL|CARD|OH|SO|GREEN|YELLOW|RED|ASC|GSO|PCA|PCD|UMP|Q[1-4])(?:$|[\s_])/i;
const STRUCTURAL_EVENT_RE = /^(?:MATCH\s+(?:START|END)|Q[1-4]|UMP)$/i;

const READY_COVERAGE_THRESHOLD = 0.75;
const PARTIAL_COVERAGE_THRESHOLD = 0.15;
const ZONE_COVERAGE_THRESHOLD = 0.5;

function formatWordTitleCase(word) {
    if (!word) return '';
    const upper = word.toUpperCase();
    if (KNOWN_ACRONYMS.has(upper)) return upper;
    // Preserve intentional mixed case (e.g. McLaren) while normalizing all-caps or all-lowercase
    const isAllLower = word === word.toLowerCase();
    const isAllUpper = word === word.toUpperCase();
    if (!isAllLower && !isAllUpper) return word;
    return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

function formatTeamPhrase(phrase) {
    return String(phrase || '')
        .trim()
        .replace(/[-_]+/g, ' ')
        .split(/\s+/)
        .filter(Boolean)
        .map(formatWordTitleCase)
        .join(' ');
}

function firstNonEmptyString(values) {
    return values.find(v => typeof v === 'string' && v.trim().length > 0)?.trim() || null;
}

function extractCompetitionFromPrefix(text) {
    if (!text) return null;
    const match = text.match(/^([a-z0-9]{2,5})[\s_-]+(?:\d{8}|\d{4}-\d{2}-\d{2})/i);
    return match ? match[1].toUpperCase() : null;
}

function resolveTeamMetaTitle(game, rawFromFields, competition) {
    const meta = game?.teamMeta || game?.metadata?.teamMeta;
    if (!Array.isArray(meta) || meta.length < 2) return null;
    const n1 = meta[0]?.name?.trim();
    const n2 = meta[1]?.name?.trim();
    if (!n1 || !n2) return null;

    const t1 = formatTeamPhrase(n1);
    const t2 = formatTeamPhrase(n2);
    return {
        title: `${t1} vs ${t2}`,
        competition: competition || extractCompetitionFromPrefix(rawFromFields),
        rawTitle: rawFromFields || `${t1} vs ${t2}`
    };
}

function resolveRawTitleString(game, index) {
    const direct = firstNonEmptyString([game?.teams, game?.name, game?.metadata?.teams]);
    if (direct) return { rawTitle: direct, isFallback: false };

    const codes = game?.teamCodes;
    if (Array.isArray(codes) && codes.length >= 2 && codes[0]?.trim?.() && codes[1]?.trim?.()) {
        return { rawTitle: `${codes[0].trim()} vs ${codes[1].trim()}`, isFallback: false };
    }
    return { rawTitle: `Game ${index + 1}`, isFallback: true };
}

function stripFilenameMetadata(rawTitle, existingComp) {
    let competition = existingComp;
    let working = rawTitle
        .replace(/\.xml$/i, '')
        .replace(/(?:^|[\s_-])converted$/i, '')
        .trim();

    const leadingCompDate = working.match(/^([a-z0-9]{2,5})[\s_-]+(?:\d{8}|\d{4}-\d{2}-\d{2})(?:[\s_-]+|$)/i);
    if (leadingCompDate) {
        if (!competition) competition = leadingCompDate[1].toUpperCase();
        working = working.slice(leadingCompDate[0].length).trim();
    } else {
        working = working.replace(/(?:^|[\s_-])(?:\d{8}|\d{4}-\d{2}-\d{2})(?=[\s_-]|$)/g, ' ').trim();
    }

    const compNoDate = working.match(/^([a-z]*\d[a-z0-9]{1,3}|[A-Z]{2,5})[\s_-]+([a-z0-9_-]+\s+v(?:s)?\.?\s+[a-z0-9_-]+)$/i);
    if (compNoDate && !competition && (/\d/.test(compNoDate[1]) || compNoDate[1] === compNoDate[1].toUpperCase())) {
        competition = compNoDate[1].toUpperCase();
        working = compNoDate[2].trim();
    }

    return { working, competition };
}

function formatVsTitle(working) {
    const vsMatch = working.match(/^(.+?)(?:[\s_-]+v(?:s)?\.?[\s_-]+)(.+)$/i);
    if (!vsMatch) return null;
    const left = formatTeamPhrase(vsMatch[1]);
    const right = formatTeamPhrase(vsMatch[2]);
    return (left && right) ? `${left} vs ${right}` : null;
}

/**
 * Parses a game record into a human-friendly Title Case match title and optional
 * competition tag, without mutating the underlying stored fields.
 *
 * @param {object} game
 * @param {number} [index=0]
 * @returns {{ title: string, competition: string | null, rawTitle: string }}
 */
export function parseMatchDisplayInfo(game, index = 0) {
    const explicitComp = firstNonEmptyString([game?.competition, game?.metadata?.competition]);
    const initialComp = explicitComp ? explicitComp.toUpperCase() : null;
    const rawFromFields = firstNonEmptyString([game?.teams, game?.name, game?.metadata?.teams]);

    const fromMeta = resolveTeamMetaTitle(game, rawFromFields, initialComp);
    if (fromMeta) return fromMeta;

    const { rawTitle, isFallback } = resolveRawTitleString(game, index);
    if (isFallback || /[<>]/.test(rawTitle)) {
        return { title: rawTitle, competition: initialComp, rawTitle };
    }

    const { working, competition } = stripFilenameMetadata(rawTitle, initialComp);
    const title = formatVsTitle(working) || formatTeamPhrase(working) || rawTitle;
    return { title, competition, rawTitle };
}

function hasZonalEventLabel(evt) {
    return Array.isArray(evt?.labels) && evt.labels.some(l => ZONAL_LABEL_RE.test(l?.text || ''));
}

function isRecognizedCanonicalCode(code) {
    return Boolean(code && (CANONICAL_EVENT_RE.test(code) || STRUCTURAL_EVENT_RE.test(code)));
}

function hasMeaningfulZoneCoverage(possessionCount, zonalPossessionCount, zonalTotalCount, recognizedCount) {
    if (possessionCount > 0) {
        const meetsShare = (zonalPossessionCount / possessionCount) >= ZONE_COVERAGE_THRESHOLD;
        const meetsFloor = zonalPossessionCount >= 2 || (possessionCount === 1 && zonalPossessionCount === 1);
        return meetsShare && meetsFloor;
    }
    return zonalTotalCount >= 2 || (recognizedCount === 1 && zonalTotalCount === 1);
}

function countCoverageMetrics(events) {
    let recognizedCount = 0;
    let possessionCount = 0;
    let zonalPossessionCount = 0;
    let zonalTotalCount = 0;

    for (const evt of events) {
        const code = typeof evt?.event === 'string' ? evt.event.trim() : '';
        if (!isRecognizedCanonicalCode(code)) continue;

        recognizedCount += 1;
        const isZonal = ZONAL_EVENT_RE.test(code) || hasZonalEventLabel(evt);
        if (isZonal) zonalTotalCount += 1;

        if (POSSESSION_EVENT_RE.test(code)) {
            possessionCount += 1;
            if (isZonal) zonalPossessionCount += 1;
        }
    }

    return { recognizedCount, possessionCount, zonalPossessionCount, zonalTotalCount };
}

function classifyCoverageFormat(ratio, metrics) {
    if (ratio < PARTIAL_COVERAGE_THRESHOLD) return 'external';
    if (ratio < READY_COVERAGE_THRESHOLD) return 'partially-mapped';
    const hasZones = hasMeaningfulZoneCoverage(
        metrics.possessionCount,
        metrics.zonalPossessionCount,
        metrics.zonalTotalCount,
        metrics.recognizedCount
    );
    return hasZones ? 'full-zones' : 'basic-tags';
}

/**
 * Classifies a match's event coding format using recognition and zone coverage,
 * without mutating the game object.
 *
 * @param {object} game
 * @returns {{
 *   format: 'full-zones' | 'basic-tags' | 'partially-mapped' | 'external' | 'none',
 *   recognizedCount: number,
 *   totalCount: number,
 *   coveragePct: number
 * }}
 */
export function detectCodingFormat(game) {
    const events = Array.isArray(game?.events) ? game.events : [];
    const totalCount = events.length;
    if (totalCount === 0) {
        return { format: 'none', recognizedCount: 0, totalCount: 0, coveragePct: 0 };
    }

    const metrics = countCoverageMetrics(events);
    const ratio = metrics.recognizedCount / totalCount;
    return {
        format: classifyCoverageFormat(ratio, metrics),
        recognizedCount: metrics.recognizedCount,
        totalCount,
        coveragePct: Math.round(ratio * 100)
    };
}

/**
 * Computes statistics from game events
 * @param {Array} gameEvents - Array of event objects
 * @returns {Object} Statistics object with event counts
 */
export const computeGameStatistics = (gameEvents) => {
    return gameEvents.reduce((stats, event) => {
        if (event && event.event) { // Ensure event and event.event are defined
            stats[event.event] = (stats[event.event] || 0) + 1;
        }
        return stats;
    }, {});
};

/**
 * Calculates time offset between video playhead and first match event.
 * Handles both positive shifts (video ahead) and negative shifts (video behind).
 *
 * @param {number} videoTimeSec - Current video playhead position in seconds
 * @param {number} eventTimeSec - Event timestamp in seconds
 * @returns {Object} Calculated offset details
 */
export function calculateVideoOffset(videoTimeSec, eventTimeSec) {
    const vSec = typeof videoTimeSec === 'number' && !isNaN(videoTimeSec) ? Math.max(0, videoTimeSec) : 0;
    const eSec = typeof eventTimeSec === 'number' && !isNaN(eventTimeSec) ? Math.max(0, eventTimeSec) : 0;
    const offsetSec = Math.round(vSec - eSec);
    const offsetMs = offsetSec * 1000;
    const sign = offsetSec >= 0 ? '+' : '-';
    const absSec = Math.abs(offsetSec);
    const m = Math.floor(absSec / 60);
    const s = Math.floor(absSec % 60);
    const formatted = `${sign}${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return {
        offsetSec,
        offsetMs,
        formatted,
        isPositive: offsetSec >= 0
    };
}

/**
 * Shifts an array of event timestamps by offsetMs (can be positive or negative).
 * Timestamps that fall below 0ms are safely clamped to 0ms (00:00).
 *
 * @param {Array} events - Array of match event objects
 * @param {number} offsetMs - Milliseconds to shift (positive or negative)
 * @returns {Array} New array of shifted event objects
 */
export function shiftEventTimings(events, offsetMs) {
    if (!Array.isArray(events)) return [];
    const shift = typeof offsetMs === 'number' && !isNaN(offsetMs) ? offsetMs : 0;
    return events.map(evt => {
        const currentMs = typeof evt.timeMs === 'number' ? evt.timeMs : 0;
        const newMs = Math.max(0, currentMs + shift);
        return {
            ...evt,
            timeMs: newMs,
            timestamp: formatTime(newMs)
        };
    });
}
