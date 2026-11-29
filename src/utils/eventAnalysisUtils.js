/**
 * Tactical event analysis and label schemas for field hockey.
 * Supports Channel tagging, Penalty Corner execution, Turnover classification,
 * and deterministic possession origin derivation (Counter-Attack vs Build-Up).
 */

export const LABEL_SCHEMAS = {
    channel: {
        group: 'Channel',
        prompt: 'Which channel did they enter?',
        description: 'Attack channel or flank entry',
        options: [
            { key: '1', text: 'Left', short: 'L' },
            { key: '2', text: 'Center', short: 'C' },
            { key: '3', text: 'Right', short: 'R' }
        ]
    },
    penaltyCorner: {
        group: 'Execution',
        prompt: 'How was the penalty corner executed?',
        description: 'Penalty corner routine execution type',
        options: [
            { key: '1', text: 'Direct', short: 'Direct' },
            { key: '2', text: 'Slip', short: 'Slip' },
            { key: '3', text: 'Broken', short: 'Broken' }
        ]
    },
    turnover: {
        group: 'Type',
        prompt: 'How was the ball won?',
        description: 'Turnover or duel resolution type',
        options: [
            { key: '1', text: 'Tackle', short: 'Tackle' },
            { key: '2', text: 'Intercept', short: 'Intercept' },
            { key: '3', text: 'Unforced', short: 'Unforced' }
        ]
    },
    shot: {
        group: 'Outcome',
        prompt: 'What was the outcome of the shot?',
        description: 'Shot execution outcome',
        options: [
            { key: '1', text: 'Goal', short: 'Goal' },
            { key: '2', text: 'Save', short: 'Save' },
            { key: '3', text: 'Wide', short: 'Wide' },
            { key: '4', text: 'PC Won', short: 'PC' }
        ]
    }
};

/**
 * Extracts team code prefix from an event name or object.
 * E.g. "FIRE CE" -> "FIRE", "TIGERS PC" -> "TIGERS".
 * @param {string|Object} eventOrCode 
 * @returns {string|null}
 */
export const extractTeamFromEvent = (eventOrCode) => {
    if (!eventOrCode) return null;
    if (typeof eventOrCode === 'object') {
        if (eventOrCode.team) return eventOrCode.team;
        eventOrCode = eventOrCode.event || '';
    }
    const parts = String(eventOrCode).trim().split(/\s+/);
    if (parts.length >= 2) {
        return parts[0];
    }
    return null;
};

/**
 * Returns matching built-in label schema for an event or code.
 * @param {string|Object} eventOrCode 
 * @returns {Object|null}
 */
export const getLabelSchemaForEvent = (eventOrCode) => {
    if (!eventOrCode) return null;
    const rawCode = typeof eventOrCode === 'object' ? (eventOrCode.event || '') : String(eventOrCode);
    const upper = rawCode.trim().toUpperCase();

    // Circle Entries & Attacking 25
    if (/\b(CE|A25E|CIRCLE\s*ENTRY|25M\s*ENTRY)\b/.test(upper)) {
        return LABEL_SCHEMAS.channel;
    }

    // Penalty Corners
    if (/\b(PC|PENALTY\s*CORNER)\b/.test(upper)) {
        return LABEL_SCHEMAS.penaltyCorner;
    }

    // Turnovers / Ball Won / Ball Lost (including zoned stems like BW2, BL3)
    if (/\b(BW\d?|BL\d?|TURNOVER|BALL\s*WON|BALL\s*LOST)\b/.test(upper)) {
        return LABEL_SCHEMAS.turnover;
    }

    // Shots & Goals
    if (/\b(SHOT)\b/.test(upper)) {
        return LABEL_SCHEMAS.shot;
    }

    return null;
};

/**
 * Determines if an event resulted from a rapid counter-attack (turnover won within windowSeconds).
 * @param {Object} targetEvent 
 * @param {Array<Object>} allEvents 
 * @param {number} windowSeconds 
 * @returns {boolean}
 */
const BALL_WON_REGEX = /\b(BW\d?|BALL\s*WON)\b/;

function isSameTeamEvent(targetTeam, evTeam) {
    if (targetTeam && evTeam) return targetTeam === evTeam;
    return !targetTeam && !evTeam;
}

function isPrecedingBallWon(ev, targetTeam) {
    const upper = String(ev.event || '').toUpperCase();
    if (!BALL_WON_REGEX.test(upper)) return false;
    const evTeam = extractTeamFromEvent(ev);
    return isSameTeamEvent(targetTeam, evTeam);
}

function isValidTargetEvent(targetEvent, allEvents) {
    if (!targetEvent || typeof targetEvent.timeMs !== 'number') return false;
    return Array.isArray(allEvents);
}

function shouldSkipEvent(ev, targetId) {
    return !ev || ev.id === targetId;
}

function isEventWithinWindow(targetTimeMs, evTimeMs, windowMs) {
    const diffMs = targetTimeMs - evTimeMs;
    if (diffMs < 0) return 'skip';
    if (diffMs > windowMs) return 'break';
    return 'in-window';
}

export const isCounterAttack = (targetEvent, allEvents = [], windowSeconds = 10) => {
    return getCounterAttackSplitSeconds(targetEvent, allEvents, windowSeconds) !== null;
};

/**
 * Returns the rounded transition split in seconds from the most recent same-team Ball Won
 * within `windowSeconds`, or `null` when the play is a settled build-up.
 * @param {Object} targetEvent
 * @param {Array<Object>} allEvents
 * @param {number} windowSeconds
 * @returns {number|null}
 */
export const getCounterAttackSplitSeconds = (targetEvent, allEvents = [], windowSeconds = 10) => {
    if (!isValidTargetEvent(targetEvent, allEvents)) return null;

    const targetTeam = extractTeamFromEvent(targetEvent);
    const targetTimeMs = targetEvent.timeMs;
    const windowMs = windowSeconds * 1000;

    for (let i = allEvents.length - 1; i >= 0; i--) {
        const ev = allEvents[i];
        if (shouldSkipEvent(ev, targetEvent.id)) continue;
        const status = isEventWithinWindow(targetTimeMs, ev.timeMs, windowMs);
        if (status === 'skip') continue;
        if (status === 'break') break;

        if (isPrecedingBallWon(ev, targetTeam)) {
            return Math.max(1, Math.round((targetTimeMs - ev.timeMs) / 1000));
        }
    }

    return null;
};

/**
 * Computes derived labels for an event (e.g. Origin: Counter vs Build-Up).
 * @param {Object} event 
 * @param {Array<Object>} allEvents 
 * @returns {Array<{ group: string, text: string }>}
 */
export const getDerivedLabels = (event, allEvents = []) => {
    if (!event) return [];
    const upper = String(event.event || '').toUpperCase();
    const isAttackingEvent = /\b(CE|A25E|CIRCLE\s*ENTRY|SHOT|GOAL)\b/.test(upper);

    if (isAttackingEvent) {
        const counter = isCounterAttack(event, allEvents);
        return [{ group: 'Origin', text: counter ? 'Counter' : 'Build-Up' }];
    }

    return [];
};

/**
 * Formats a label object or array of labels into a readable string.
 * @param {Object|Array<Object>|null} labels 
 * @returns {string}
 */
export const formatLabelText = (labels) => {
    if (!labels) return '';
    if (!Array.isArray(labels)) {
        return labels.text || '';
    }
    return labels.map(l => l.text).filter(Boolean).join(' · ');
};

/**
 * Returns a user-friendly plain English name for an event code or string.
 * E.g. 'PRIDE CE' -> 'Circle Entry', 'THUNDER A25E' -> 'Attacking 25m Entry'.
 * @param {string|Object} eventOrCode 
 * @returns {string}
 */
export const getFriendlyEventName = (eventOrCode) => {
    if (!eventOrCode) return '';
    let raw = typeof eventOrCode === 'object' ? (eventOrCode.event || '') : String(eventOrCode);
    raw = raw.trim();

    const FRIENDLY_EVENT_PATTERNS = [
        [/^CE\b|CIRCLE\s*ENTRY/i, 'Circle Entry'],
        [/^A25E\b|25M\s*ENTRY/i, 'Attacking 25m Entry'],
        [/^BW\b|BALL\s*WON/i, 'Ball Won'],
        [/^BL\b|BALL\s*LOST/i, 'Ball Lost'],
        [/^(PC|APC)\b|PENALTY\s*CORNER/i, 'Penalty Corner'],
        [/^SHOT\b/i, 'Shot'],
        [/^GOAL\b/i, 'Goal'],
        [/^BS1\b/i, 'Build-Up Zone 1'],
        [/^BS2\b/i, 'Build-Up Zone 2'],
        [/^BS3\b/i, 'Build-Up Zone 3'],
        [/^BS4\b/i, 'Build-Up Zone 4']
    ];
    const mapCode = (str) => {
        const upper = str.trim().toUpperCase();
        for (const [regex, label] of FRIENDLY_EVENT_PATTERNS) {
            if (regex.test(upper)) return label;
        }
        return null;
    };

    const direct = mapCode(raw);
    if (direct) return direct;

    const parts = raw.split(/\s+/);
    if (parts.length >= 2) {
        const withoutTeam = parts.slice(1).join(' ');
        const matched = mapCode(withoutTeam);
        if (matched) return matched;
    }

    return raw;
};

/**
 * Calculates the video lead-in (pre-roll) duration in seconds for Label Sweep.
 * Enforces an ergonomic minimum of 8 seconds of build-up context while respecting
 * larger custom lead times configured on the event.
 * 
 * @param {Object} event - Event object with optional lead or leadTime
 * @returns {number} Lead seconds (>= 8)
 */
export const getSweepLeadSeconds = (event) => {
    if (!event) return 8;
    const rawLead = event.lead ?? event.leadTime;
    const num = Number(rawLead);
    if (Number.isFinite(num) && num > 0) {
        return Math.max(8, num);
    }
    return 8;
};

/**
 * Calculates the exact video seek position in seconds for reviewing an event during sweep.
 * Safely clamps to 0 for events near the beginning of match footage.
 * 
 * @param {Object} event - Event object with timeMs and optional lead
 * @returns {number} Non-negative seek time in seconds
 */
export const getSweepSeekSeconds = (event) => {
    if (!event || typeof event.timeMs !== 'number') return 0;
    const leadSec = getSweepLeadSeconds(event);
    return Math.max(0, (event.timeMs / 1000) - leadSec);
};

/**
 * Calculates grouped sweep scope options (presets) for a list of timeline events.
 * Enables 1-tap focused sweeps (e.g. Pride Circle Entries) vs full match audits.
 * @param {Array<Object>} timelineEvents 
 * @returns {Array<Object>}
 */
export const getSweepScopeOptions = (timelineEvents = []) => {
    if (!Array.isArray(timelineEvents)) return [];

    const candidates = timelineEvents.filter(e => Boolean(getLabelSchemaForEvent(e)));
    if (candidates.length === 0) return [];

    const unlabelled = candidates.filter(e => !Array.isArray(e.labels) || e.labels.length === 0);
    const targetPool = unlabelled.length > 0 ? unlabelled : candidates;

    const formatSweepEstTime = (count, isFullAudit = false) => {
        const totalSec = count * 8;
        if (totalSec < 60) {
            return `~${Math.max(15, totalSec)}s pass`;
        }
        const mins = Math.max(1, Math.round(totalSec / 60));
        return isFullAudit ? `~${mins}m full audit` : `~${mins}m pass`;
    };

    const options = [];
    const teamMap = new Map();

    targetPool.forEach(ev => {
        const team = extractTeamFromEvent(ev) || 'Unassigned';
        if (!teamMap.has(team)) {
            teamMap.set(team, []);
        }
        teamMap.get(team).push(ev);
    });

    teamMap.forEach((teamEvents, team) => {
        // Circle Entries
        const ceEvents = teamEvents.filter(e => /\b(CE|CIRCLE\s*ENTRY)\b/i.test(e.event));
        if (ceEvents.length > 0) {
            options.push({
                id: `${team}-CE`,
                team,
                type: 'CE',
                label: `${team} Circle Entries (${ceEvents.length})`,
                description: 'Categorize entry channels (Left, Center, Right)',
                count: ceEvents.length,
                estTime: formatSweepEstTime(ceEvents.length),
                filter: (e) => (extractTeamFromEvent(e) || 'Unassigned') === team && /\b(CE|CIRCLE\s*ENTRY)\b/i.test(e.event)
            });
        }

        // Attacking 25s
        const a25Events = teamEvents.filter(e => /\b(A25E|25M\s*ENTRY)\b/i.test(e.event));
        if (a25Events.length > 0) {
            options.push({
                id: `${team}-A25E`,
                team,
                type: 'A25E',
                label: `${team} Attacking 25s (${a25Events.length})`,
                description: 'Categorize 25m entry channels',
                count: a25Events.length,
                estTime: formatSweepEstTime(a25Events.length),
                filter: (e) => (extractTeamFromEvent(e) || 'Unassigned') === team && /\b(A25E|25M\s*ENTRY)\b/i.test(e.event)
            });
        }

        // Ball Won / Turnovers
        const bwEvents = teamEvents.filter(e => /\b(BW|BALL\s*WON|TURNOVER)\b/i.test(e.event));
        if (bwEvents.length > 0) {
            options.push({
                id: `${team}-BW`,
                team,
                type: 'BW',
                label: `${team} Turnovers / Ball Won (${bwEvents.length})`,
                description: 'Classify tackle vs intercept vs unforced',
                count: bwEvents.length,
                estTime: formatSweepEstTime(bwEvents.length),
                filter: (e) => (extractTeamFromEvent(e) || 'Unassigned') === team && /\b(BW|BALL\s*WON|TURNOVER)\b/i.test(e.event)
            });
        }

        // All for this team
        if (teamEvents.length > 0) {
            options.push({
                id: `${team}-ALL`,
                team,
                type: 'ALL',
                label: `All ${team} Events (${teamEvents.length})`,
                description: `Complete sweep for ${team}`,
                count: teamEvents.length,
                estTime: formatSweepEstTime(teamEvents.length),
                filter: (e) => (extractTeamFromEvent(e) || 'Unassigned') === team
            });
        }
    });

    // All match events
    options.push({
        id: 'all',
        label: `All Match Events (${targetPool.length})`,
        description: 'Full sweep across all teams and schemas',
        count: targetPool.length,
        estTime: formatSweepEstTime(targetPool.length, true),
        filter: () => true
    });

    return options;
};
