/**
 * Returns an array of invalid events for a given game object.
 * An event is invalid if it is missing a non-empty event name or a valid timeMs.
 * @param {Object} game - Game data object containing events
 * @returns {Array} Array of invalid event objects (with their index in the original array)
 */
export const getInvalidEvents = (game) => {
    if (!game || !Array.isArray(game.events)) return [];
    return game.events
        .map((event, idx) => ({ event, idx }))
        .filter(({ event }) => !isValidEvent(event));
};

const isValidEvent = (event) => (
    !!event &&
    typeof event.event === 'string' &&
    !!event.event.trim() &&
    typeof event.timeMs === 'number' &&
    isFinite(event.timeMs)
);

// XML utility functions
import { escapeXml, logger } from './formatUtils.js';
import { notificationService } from '../services/notificationService.js';
import { getDerivedLabels } from './eventAnalysisUtils.js';
import { getTeamColor } from '../components/teamPalette.js';

const CLIP_LEAD_SECONDS = 5;
const CLIP_LAG_SECONDS = 5;

const NOTE_GROUPS = new Set(['notes', 'note', 'comment', 'comments']);
const FAVORITE_GROUPS = new Set(['favorite', 'favourite', 'starred', 'fav']);
const PLAYLIST_GROUPS = new Set(['playlist', 'playlists']);

const formatSeconds = (seconds) => seconds.toFixed(2);

function formatPlaylistsMeta(playlists) {
    if (!Array.isArray(playlists) || playlists.length === 0) return null;
    const compact = playlists
        .filter(p => p && typeof p.id === 'string' && typeof p.name === 'string' && p.name.trim())
        .map(p => ({ id: p.id, name: p.name.trim() }));
    if (compact.length === 0) return null;
    try {
        return JSON.stringify(compact);
    } catch {
        return null;
    }
}

function formatTeamMeta(teamMeta) {
    if (!teamMeta) return null;
    try {
        return typeof teamMeta === 'string' ? teamMeta : JSON.stringify(teamMeta);
    } catch {
        return null;
    }
}

function formatTeamCodes(codes) {
    if (Array.isArray(codes) && codes.length > 0) return codes.join(',');
    if (typeof codes === 'string' && codes.trim()) return codes.trim();
    return null;
}

function formatTeamColors(colors) {
    if (!Array.isArray(colors) || colors.length < 2) return null;
    const [c1, c2] = colors.map(c => (typeof c === 'string' ? c.trim() : ''));
    return getTeamColor(c1) && getTeamColor(c2) ? `${c1},${c2}` : null;
}

function parseTeamColorsAttribute(raw) {
    if (typeof raw !== 'string' || !raw.trim()) return null;
    const parts = raw.split(',').map(s => s.trim()).filter(Boolean);
    if (parts.length < 2) return null;
    return getTeamColor(parts[0]) && getTeamColor(parts[1]) ? [parts[0], parts[1]] : null;
}

const METADATA_ATTR_MAPPERS = [
    ['app', m => m.app],
    ['game_id', m => m.gameId],
    ['teams', m => m.teams],
    ['team_codes', m => formatTeamCodes(m.teamCodes)],
    ['team_colors', m => formatTeamColors(m.teamColors)],
    ['team_meta', m => formatTeamMeta(m.teamMeta)],
    ['elapsed_time', m => (Number.isFinite(Number(m.elapsedTime)) && m.elapsedTime !== null ? String(Number(m.elapsedTime)) : null)],
    ['timestamp', m => m.timestamp],
    ['video_offset', m => (Number.isFinite(Number(m.videoOffsetMs)) && m.videoOffsetMs !== null ? String(Number(m.videoOffsetMs)) : null)],
    ['video_url', m => (typeof m.videoUrl === 'string' && m.videoUrl.trim() ? m.videoUrl.trim() : null)],
    ['last_updated', m => (typeof m.lastUpdated === 'string' && m.lastUpdated.trim() ? m.lastUpdated.trim() : null)],
    ['playlists', m => formatPlaylistsMeta(m.playlists)]
];

const formatFileOpeningTag = (metadata) => {
    if (!metadata || typeof metadata !== 'object') return '<file>';
    const attrs = [];
    for (const [attrName, extractor] of METADATA_ATTR_MAPPERS) {
        const val = extractor(metadata);
        if (val) attrs.push(`${attrName}="${escapeXml(val)}"`);
    }
    return attrs.length > 0 ? `<file ${attrs.join(' ')}>` : '<file>';
};

/**
 * Builds a complete Sportscode XML document from event data.
 * Each event becomes an instance with a clip window around the event time,
 * and each distinct code becomes a row referenced by the instance's code_id.
 * The clip window uses each event's lead and lag (in seconds) when present,
 * otherwise CLIP_LEAD_SECONDS and CLIP_LAG_SECONDS.
 * Event labels and derived origin labels (Counter vs Build-Up) are emitted as <label> tags.
 * @param {Array} events - Array of event objects ({ event, timeMs, lead?, lag?, labels? })
 * @param {Object} [metadata=null] - Optional game-level metadata serialized as root <file> attributes
 * @returns {string} Sportscode XML document
 */
function buildEventPlaylistMap(playlists) {
    const map = new Map();
    if (!Array.isArray(playlists)) return map;
    playlists.forEach(pl => {
        if (!pl || typeof pl.name !== 'string' || !pl.name.trim() || !Array.isArray(pl.eventIds)) return;
        const name = pl.name.trim();
        pl.eventIds.forEach(eventId => {
            if (!eventId) return;
            const list = map.get(eventId) || [];
            if (!list.includes(name)) list.push(name);
            map.set(eventId, list);
        });
    });
    return map;
}

function appendPlaylistLabels(combinedLabels, eventId, eventPlaylistMap) {
    if (!eventId || !eventPlaylistMap.has(eventId)) return;
    eventPlaylistMap.get(eventId).forEach(name => {
        const exists = combinedLabels.some(
            l => l && l.group && PLAYLIST_GROUPS.has(l.group.trim().toLowerCase()) && l.text === name
        );
        if (!exists) {
            combinedLabels.push({ group: 'Playlist', text: name });
        }
    });
}

export const generateSportscodeXml = (events, metadata = null) => {
    const validEvents = (Array.isArray(events) ? events : []).filter(isValidEvent);
    const rowIds = new Map();
    const eventPlaylistMap = buildEventPlaylistMap(metadata?.playlists);

    const instances = validEvents.map((logEntry, index) => {
        const code = logEntry.event;
        if (!rowIds.has(code)) {
            rowIds.set(code, rowIds.size + 1);
        }
        const eventSeconds = logEntry.timeMs / 1000;
        const start = Math.max(0, eventSeconds - (logEntry.lead ?? CLIP_LEAD_SECONDS));
        const end = eventSeconds + (logEntry.lag ?? CLIP_LAG_SECONDS);

        const explicitLabels = Array.isArray(logEntry.labels)
            ? logEntry.labels
            : (logEntry.labels ? [logEntry.labels] : []);
        const derived = getDerivedLabels(logEntry, validEvents);
        const combinedLabels = [...explicitLabels];
        derived.forEach(d => {
            if (!combinedLabels.some(l => l.group === d.group)) {
                combinedLabels.push(d);
            }
        });

        if (typeof logEntry.note === 'string' && logEntry.note.trim()) {
            const hasNotesLabel = combinedLabels.some(l => l && l.group && NOTE_GROUPS.has(l.group.trim().toLowerCase()));
            if (!hasNotesLabel) {
                combinedLabels.push({ group: 'Notes', text: logEntry.note.trim() });
            }
        }

        if (logEntry.isFavorite || logEntry.favorite || logEntry.favourite) {
            const hasFavLabel = combinedLabels.some(l => l && l.group && FAVORITE_GROUPS.has(l.group.trim().toLowerCase()));
            if (!hasFavLabel) {
                combinedLabels.push({ group: 'Favorite', text: 'Yes' });
            }
        }

        appendPlaylistLabels(combinedLabels, logEntry.id, eventPlaylistMap);

        const labelXml = combinedLabels
            .filter(l => l && l.text)
            .map(l => [
                '      <label>',
                `        <group>${escapeXml(l.group || 'Label')}</group>`,
                `        <text>${escapeXml(l.text)}</text>`,
                '      </label>'
            ].join('\n'));

        const instanceLines = [
            '    <instance>',
            `      <ID>${index + 1}</ID>`,
            `      <start>${formatSeconds(start)}</start>`,
            `      <end>${formatSeconds(end)}</end>`,
            `      <code_id>${rowIds.get(code)}</code_id>`,
            `      <code>${escapeXml(code)}</code>`,
            ...labelXml,
            '    </instance>'
        ];
        return instanceLines.join('\n');
    });

    const rows = Array.from(rowIds.entries()).map(([code, id]) => [
        '    <row>',
        `      <id>${id}</id>`,
        `      <name>${escapeXml(code)}</name>`,
        '    </row>'
    ].join('\n'));

    const section = (tag, items) => items.length > 0
        ? `  <${tag}>\n${items.join('\n')}\n  </${tag}>`
        : `  <${tag} />`;

    return [
        '<?xml version="1.0" encoding="utf-8"?>',
        formatFileOpeningTag(metadata),
        section('ALL_INSTANCES', instances),
        section('ROWS', rows),
        '</file>'
    ].join('\n');
};

/**
 * Copies XML content to clipboard
 * @param {string} xmlContent - XML content to copy
 */
export const copyXmlToClipboard = (xmlContent) => {
    if (!xmlContent) {
        logger.warn('No XML content to copy.');
        return;
    }
    navigator.clipboard.writeText(xmlContent)
        .then(() => {
            logger.log('XML content copied to clipboard.');
            notificationService.notify('XML content copied to clipboard.', 'success');
        })
        .catch((err) => {
            logger.error('Failed to copy XML content to clipboard:', err);
            notificationService.notify('Failed to copy XML content to clipboard.', 'error');
        });
};

const childElements = (node, tagName) =>
    Array.from(node?.children || []).filter(child => child.nodeName === tagName);

const childText = (node, tagName) => {
    const child = childElements(node, tagName)[0];
    return child ? child.textContent.trim() : undefined;
};

/**
 * Returns the ALL_INSTANCES element if the document is a Sportscode file, otherwise null
 * @param {Document} xmlDoc - Parsed XML document
 * @returns {Element|null}
 */
const getSportscodeInstancesElement = (xmlDoc) => {
    const root = xmlDoc?.documentElement;
    if (!root || root.nodeName !== 'file') return null;
    return childElements(root, 'ALL_INSTANCES')[0] || null;
};

/**
 * Reads the raw fields of a Sportscode instance element
 * @param {Element} node - <instance> element
 * @returns {Object} Instance fields with numeric start/end and optional labels
 */
const readSportscodeInstance = (node) => {
    const startText = childText(node, 'start');
    const endText = childText(node, 'end');
    const labelNodes = childElements(node, 'label');
    const labels = labelNodes.map(lbl => ({
        group: childText(lbl, 'group') || '',
        text: childText(lbl, 'text') || ''
    })).filter(l => l.text);

    return {
        id: childText(node, 'ID'),
        code: childText(node, 'code'),
        codeId: childText(node, 'code_id'),
        start: startText ? Number(startText) : NaN,
        end: endText ? Number(endText) : NaN,
        labels: labels.length > 0 ? labels : undefined
    };
};

const roundToMs = (seconds) => Math.round(seconds * 1000) / 1000;

const calculateEventTiming = (code, start, end) => {
    if (start === 0 && end <= CLIP_LEAD_SECONDS + CLIP_LAG_SECONDS) {
        return { event: code, timeMs: Math.round(Math.max(0, end - CLIP_LAG_SECONDS) * 1000) };
    }
    const timeMs = Math.round(((start + end) / 2) * 1000);
    const eventSeconds = timeMs / 1000;
    const lead = roundToMs(eventSeconds - start);
    const lag = roundToMs(end - eventSeconds);
    if (lead === CLIP_LEAD_SECONDS && lag === CLIP_LAG_SECONDS) {
        return { event: code, timeMs };
    }
    return { event: code, timeMs, lead, lag };
};

function classifyReservedLabel(lbl, state) {
    if (!lbl || !lbl.text) return;
    const groupNorm = (lbl.group || '').trim().toLowerCase();
    const textTrimmed = lbl.text.trim();
    const textNorm = textTrimmed.toLowerCase();

    if (NOTE_GROUPS.has(groupNorm)) {
        state.note = textTrimmed;
    } else if (FAVORITE_GROUPS.has(groupNorm)) {
        if (textNorm !== 'no' && textNorm !== 'false') state.isFavorite = true;
    } else if (PLAYLIST_GROUPS.has(groupNorm)) {
        if (!state.playlistNames.includes(textTrimmed)) state.playlistNames.push(textTrimmed);
    } else {
        state.domainLabels.push(lbl);
    }
}

const extractReservedLabels = (labels) => {
    if (!Array.isArray(labels) || labels.length === 0) {
        return { note: undefined, isFavorite: false, playlistNames: undefined, domainLabels: undefined };
    }
    const state = { note: undefined, isFavorite: false, playlistNames: [], domainLabels: [] };
    labels.forEach(lbl => classifyReservedLabel(lbl, state));

    return {
        note: state.note,
        isFavorite: state.isFavorite,
        playlistNames: state.playlistNames.length > 0 ? state.playlistNames : undefined,
        domainLabels: state.domainLabels.length > 0 ? state.domainLabels : undefined
    };
};

/**
 * Converts an instance clip window back to an event.
 * Clips that start at 0 and are no longer than the default export window are treated as
 * clamped exports, so the event time is recovered from the end of the clip and the
 * default lead and lag apply.
 * Other clips are centred on the event, with lead and lag set so that exporting again
 * reproduces the same start and end. They are omitted when they match the defaults.
 * @param {string} code - Instance code
 * @param {number} start - Clip start in seconds
 * @param {number} end - Clip end in seconds
 * @param {Array<Object>} [labels] - Optional instance labels
 * @returns {Object} Event object ({ event, timeMs, lead?, lag?, labels? })
 */
const instanceToEventWithPlaylists = (code, start, end, labels) => {
    const evt = calculateEventTiming(code, start, end);
    const { note, isFavorite, playlistNames, domainLabels } = extractReservedLabels(labels);
    if (domainLabels) evt.labels = domainLabels;
    if (note) evt.note = note;
    if (isFavorite) {
        evt.isFavorite = true;
        evt.favorite = true;
    }
    return { evt, playlistNames };
};

const parseJsonAttribute = (raw) => {
    if (!raw) return null;
    try {
        return JSON.parse(raw);
    } catch {
        return null;
    }
};

const parsePlaylistsAttribute = (raw) => {
    const parsed = parseJsonAttribute(raw);
    if (!Array.isArray(parsed)) return null;
    const valid = parsed
        .filter(p => p && typeof p.id === 'string' && typeof p.name === 'string' && p.name.trim())
        .map(p => ({ id: p.id, name: p.name.trim() }));
    return valid.length > 0 ? valid : null;
};

const extractGameMetadataFromXmlDoc = (xmlDoc) => {
    const root = xmlDoc?.documentElement;
    if (!root) return {};

    const getAttr = (...names) => {
        for (const name of names) {
            const val = root.getAttribute(name);
            if (val !== null && val !== undefined && val !== '') return val;
        }
        return null;
    };

    const gameId = getAttr('game_id', 'gameId');
    const teams = getAttr('teams');
    const teamCodesStr = getAttr('team_codes', 'teamCodes');
    const teamCodes = teamCodesStr ? teamCodesStr.split(',').map(s => s.trim()).filter(Boolean) : null;
    const teamColors = parseTeamColorsAttribute(getAttr('team_colors', 'teamColors'));
    const teamMeta = parseJsonAttribute(getAttr('team_meta', 'teamMeta'));

    const elapsedTimeStr = getAttr('elapsed_time', 'elapsedTime');
    const elapsedTime = elapsedTimeStr !== null && !isNaN(Number(elapsedTimeStr)) ? Number(elapsedTimeStr) : null;

    const timestamp = getAttr('timestamp');

    const videoOffsetStr = getAttr('video_offset', 'videoOffset');
    const videoOffsetMs = videoOffsetStr !== null && !isNaN(Number(videoOffsetStr)) ? Number(videoOffsetStr) : null;

    const videoUrl = getAttr('video_url', 'videoUrl');
    const lastUpdated = getAttr('last_updated', 'lastUpdated');
    const playlists = parsePlaylistsAttribute(getAttr('playlists'));

    // Check legacy <game teams="..."> format
    const legacyGame = xmlDoc.querySelector('game');
    const legacyTeams = legacyGame?.getAttribute('teams') || null;

    return {
        gameId,
        teams: teams || legacyTeams,
        teamCodes,
        ...(teamColors ? { teamColors } : {}),
        teamMeta,
        elapsedTime,
        timestamp,
        videoOffsetMs,
        ...(videoUrl ? { videoUrl } : {}),
        ...(lastUpdated ? { lastUpdated } : {}),
        ...(playlists ? { playlists } : {})
    };
};

function rehydratePlaylistsFromXml(events, eventPlaylistNames, metaPlaylists) {
    const byKey = new Map();
    if (Array.isArray(metaPlaylists)) {
        metaPlaylists.forEach(pl => {
            const key = pl.name.trim().toLowerCase();
            if (!byKey.has(key)) {
                byKey.set(key, { id: pl.id, name: pl.name.trim(), eventIds: [] });
            }
        });
    }

    events.forEach((evt, idx) => {
        if (!evt.id) {
            evt.id = `evt-xml-${idx + 1}-${evt.timeMs || 0}`;
        }
        const names = eventPlaylistNames[idx];
        if (!Array.isArray(names)) return;
        names.forEach(name => {
            const key = name.trim().toLowerCase();
            let target = byKey.get(key);
            if (!target) {
                target = { id: `pl-xml-${byKey.size + 1}`, name: name.trim(), eventIds: [] };
                byKey.set(key, target);
            }
            if (!target.eventIds.includes(evt.id)) {
                target.eventIds.push(evt.id);
            }
        });
    });

    return Array.from(byKey.values());
}

/**
 * Parses XML content to extract event data
 * @param {string} xmlContent - XML content to parse
 * @returns {Array} Array of event objects
 */
export const parseXmlToEvents = (xmlContent) => {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlContent, 'application/xml');

    const instancesElement = getSportscodeInstancesElement(xmlDoc);
    let events = [];
    const eventPlaylistNames = [];

    if (instancesElement) {
        childElements(instancesElement, 'instance')
            .map(readSportscodeInstance)
            .filter(({ code, start, end }) => code && isFinite(start) && isFinite(end))
            .forEach(({ code, start, end, labels }) => {
                const { evt, playlistNames } = instanceToEventWithPlaylists(code, start, end, labels);
                events.push(evt);
                eventPlaylistNames.push(playlistNames);
            });
    } else {
        // Legacy custom export format: <game teams=".."><events><event event=".." timeMs=".." /></events></game>
        const eventNodes = Array.from(xmlDoc.getElementsByTagName('event'));

        if (eventNodes.length > 0) {
            events = eventNodes.map(node => {
                const eventName = node.getAttribute('event');
                const timeMs = node.getAttribute('timeMs');
                const favouriteAttr = node.getAttribute('favourite');
                if (eventName && timeMs) {
                    const eventObj = {
                        event: eventName,
                        timeMs: parseInt(timeMs, 10)
                    };
                    if (favouriteAttr === 'true') {
                        eventObj.favourite = true;
                    }
                    return eventObj;
                }
                return null;
            }).filter(Boolean);
        } else {
            // Loose <instance> elements without a <file> root
            Array.from(xmlDoc.getElementsByTagName('instance')).forEach(node => {
                const parsed = readSportscodeInstance(node);
                if (parsed.code && isFinite(parsed.start) && isFinite(parsed.end)) {
                    const { evt, playlistNames } = instanceToEventWithPlaylists(parsed.code, parsed.start, parsed.end, parsed.labels);
                    events.push(evt);
                    eventPlaylistNames.push(playlistNames);
                }
            });
        }
    }

    const gameMetadata = extractGameMetadataFromXmlDoc(xmlDoc);
    const hasEventPlaylists = eventPlaylistNames.some(list => Array.isArray(list) && list.length > 0);
    if (hasEventPlaylists || (Array.isArray(gameMetadata.playlists) && gameMetadata.playlists.length > 0)) {
        gameMetadata.playlists = rehydratePlaylistsFromXml(events, eventPlaylistNames, gameMetadata.playlists);
    }

    const hasAnyMeta = Object.values(gameMetadata).some(v => v !== null && v !== undefined);
    if (hasAnyMeta) {
        events.gameMetadata = gameMetadata;
        if (gameMetadata.teams) {
            events.teamsAttribute = gameMetadata.teams;
        }
    }

    return events;
};

/**
 * Validates a Sportscode document's instances against its rows
 * @param {Document} xmlDoc - Parsed XML document
 * @param {Element} instancesElement - ALL_INSTANCES element
 * @throws {Error} If any instance is invalid or none are present
 */
const validateSportscodeDocument = (xmlDoc, instancesElement) => {
    const instanceNodes = childElements(instancesElement, 'instance');
    if (instanceNodes.length === 0) {
        throw new Error('No instances found in the Sportscode XML file.');
    }

    const rowsElement = childElements(xmlDoc.documentElement, 'ROWS')[0];
    const rowIds = new Set(
        childElements(rowsElement, 'row')
            .map(row => childText(row, 'id'))
            .filter(Boolean)
    );

    instanceNodes.forEach((node, index) => {
        const { id, code, codeId, start, end } = readSportscodeInstance(node);
        const label = id ? `instance ${id}` : `instance #${index + 1}`;

        if (!id || !code) {
            throw new Error(`Invalid ${label}: ID and code are required.`);
        }
        if (!isFinite(start) || !isFinite(end)) {
            throw new Error(`Invalid ${label}: start and end must be numbers.`);
        }
        if (end < start) {
            throw new Error(`Invalid ${label}: end must not be before start.`);
        }
        if (codeId !== undefined && !rowIds.has(codeId)) {
            throw new Error(`Invalid ${label}: code_id ${codeId} has no matching row.`);
        }
    });
};

/**
 * Validates XML structure for correctness
 * @param {string} xmlContent - XML content to validate
 * @returns {Document} Parsed XML document if valid
 * @throws {Error} If XML structure is invalid
 */
export const validateXmlStructure = (xmlContent) => {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlContent, 'application/xml');

    if (xmlDoc.querySelector('parsererror')) {
        throw new Error('Invalid XML format.');
    }

    const instancesElement = getSportscodeInstancesElement(xmlDoc);
    if (instancesElement) {
        validateSportscodeDocument(xmlDoc, instancesElement);
        return xmlDoc;
    }

    // Legacy custom export format (<event> elements)
    const eventNodes = Array.from(xmlDoc.getElementsByTagName('event'));

    if (eventNodes.length > 0) {
        // Relaxed: skip invalid events, only fail if none are valid
        let validEventFound = false;
        eventNodes.forEach(node => {
            const eventName = node.getAttribute('event');
            const timeMs = node.getAttribute('timeMs');

            if (!eventName || !timeMs || isNaN(parseInt(timeMs, 10))) {
                return;
            }
            validEventFound = true;
        });
        if (!validEventFound) {
            throw new Error('No valid events found in XML.');
        }
    } else {
        // Loose <instance> elements without a <file> root
        const instanceNodes = Array.from(xmlDoc.getElementsByTagName('instance'));
        if (instanceNodes.length === 0) {
            throw new Error('No events or instances found in the XML file.');
        }

        instanceNodes.forEach(node => {
            const id = node.getElementsByTagName('ID')[0]?.textContent;
            const start = node.getElementsByTagName('start')[0]?.textContent;
            const end = node.getElementsByTagName('end')[0]?.textContent;
            const code = node.getElementsByTagName('code')[0]?.textContent;

            if (!id || !start || !end || !code) {
                throw new Error('Invalid instance data in XML.');
            }
        });
    }

    return xmlDoc;
};

const pickFirstDefined = (...vals) => {
    for (const v of vals) {
        if (v !== undefined && v !== null && v !== '') return v;
    }
    return null;
};

const extractGameMetadataForExport = (game) => ({
    app: 'simple-coding',
    gameId: pickFirstDefined(game.id),
    teams: pickFirstDefined(game.teams),
    teamCodes: pickFirstDefined(game.teamCodes),
    teamColors: pickFirstDefined(game.teamColors, game.metadata?.teamColors),
    teamMeta: pickFirstDefined(game.teamMeta, game.metadata?.teamMeta, Array.isArray(game.teams) ? game.teams : null),
    elapsedTime: game.elapsedTime !== undefined ? game.elapsedTime : null,
    timestamp: pickFirstDefined(game.timestamp, game.metadata?.timestamp),
    videoOffsetMs: game.videoOffsetMs ?? game.metadata?.videoOffsetMs ?? null,
    videoUrl: pickFirstDefined(game.videoUrl, game.metadata?.videoUrl),
    lastUpdated: pickFirstDefined(game.lastUpdated, game.metadata?.lastUpdated),
    playlists: pickFirstDefined(game.metadata?.playlists, game.playlists)
});

/**
 * Generate Sportscode XML for a complete game suitable for export, embedding lossless metadata on the root element.
 * @param {Object} game - Game data object containing events and metadata
 * @param {string|number} [gameTitle] - Display name or index of the game (unused)
 * @returns {string} Sportscode XML document for the game
 */
export const generateGameXml = (game, gameTitle) => {
    if (!game) return generateSportscodeXml([]);
    return generateSportscodeXml(game.events, extractGameMetadataForExport(game));
};

const enrichDuplicateEvent = (target, source) => {
    if (!target.note && source.note) {
        target.note = source.note;
    }
    if (!target.isFavorite && (source.isFavorite || source.favorite)) {
        target.isFavorite = true;
        target.favorite = true;
    }
    if (!Array.isArray(source.labels) || source.labels.length === 0) return;

    if (!Array.isArray(target.labels)) {
        target.labels = [...source.labels];
        return;
    }
    source.labels.forEach(l => {
        if (!target.labels.some(existing => existing.group === l.group && existing.text === l.text)) {
            target.labels.push(l);
        }
    });
};

/**
 * Merges two event arrays chronologically, deduplicating identical events within a time tolerance.
 * Two events are duplicates if they share the same event name/code and their timeMs differs by <= dedupeWindowMs.
 *
 * @param {Array} baseEvents - Existing event stream
 * @param {Array} incomingEvents - New event stream to append/merge
 * @param {Object} [options={}] - Configuration options
 * @param {number} [options.dedupeWindowMs=500] - Tolerance window in ms for duplicate detection
 * @returns {Array} Array of chronologically merged events, with .addedCount and .duplicateCount properties attached
 */
export const mergeXmlEventStreams = (baseEvents = [], incomingEvents = [], options = {}) => {
    const dedupeWindowMs = typeof options.dedupeWindowMs === 'number' ? options.dedupeWindowMs : 500;
    const base = Array.isArray(baseEvents) ? baseEvents.slice() : [];
    const incoming = Array.isArray(incomingEvents) ? incomingEvents.slice() : [];

    let duplicateCount = 0;
    let addedCount = 0;

    const findDuplicate = (cand, targetList) => {
        return targetList.find(item =>
            item &&
            item.event === cand.event &&
            Math.abs((item.timeMs || 0) - (cand.timeMs || 0)) <= dedupeWindowMs
        );
    };

    const acceptedIncoming = [];
    for (const ev of incoming) {
        if (!ev || !ev.event) continue;
        const duplicate = findDuplicate(ev, base) || findDuplicate(ev, acceptedIncoming);
        if (duplicate) {
            duplicateCount++;
            enrichDuplicateEvent(duplicate, ev);
        } else {
            acceptedIncoming.push(ev);
            addedCount++;
        }
    }

    const merged = [...base, ...acceptedIncoming];
    merged.sort((a, b) => (a.timeMs || 0) - (b.timeMs || 0));

    merged.addedCount = addedCount;
    merged.duplicateCount = duplicateCount;
    if (base.teamsAttribute || incoming.teamsAttribute) {
        merged.teamsAttribute = base.teamsAttribute || incoming.teamsAttribute;
    }
    return merged;
};
