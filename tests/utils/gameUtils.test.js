import { parseMatchDisplayInfo, detectCodingFormat } from '../../src/utils/gameUtils.js';

describe('parseMatchDisplayInfo', () => {
    test('parses raw imported filename with competition, date, and trailing converted', () => {
        const result = parseMatchDisplayInfo({ teams: 'h1m 20261121 fire v hcm converted' }, 0);
        expect(result).toEqual({
            title: 'Fire vs HCM',
            competition: 'H1M',
            rawTitle: 'h1m 20261121 fire v hcm converted'
        });
    });

    test('parses hyphenated non-H1 competition filename', () => {
        const result = parseMatchDisplayInfo({ teams: 'plm-20261121-forestville-v-burnside-converted' }, 0);
        expect(result).toEqual({
            title: 'Forestville vs Burnside',
            competition: 'PLM',
            rawTitle: 'plm-20261121-forestville-v-burnside-converted'
        });
    });

    test('normalizes ALL CAPS manual/live titles to Title Case while preserving acronyms', () => {
        expect(parseMatchDisplayInfo({ teams: 'FIRE vs TIGERS' }, 0).title).toBe('Fire vs Tigers');
        expect(parseMatchDisplayInfo({ teams: 'NSW vs VIC' }, 0).title).toBe('NSW vs VIC');
    });

    test('prefers structured teamMeta full club names over raw teams string', () => {
        const result = parseMatchDisplayInfo({
            teams: 'h1w 20261121 fire v hcm converted',
            teamMeta: [
                { name: 'Adelaide Fire', code: 'FIRE', color: 'red' },
                { name: 'Hockey Club Melbourne', code: 'HCM', color: 'navy' }
            ]
        }, 0);
        expect(result.title).toBe('Adelaide Fire vs Hockey Club Melbourne');
        expect(result.competition).toBe('H1W');
    });

    test('preserves untrusted/HTML-like strings untouched without throwing', () => {
        const xss = '<script>alert(1)</script><img src=x onerror=alert(2)>';
        const result = parseMatchDisplayInfo({ teams: xss }, 0);
        expect(result.title).toBe(xss);
        expect(result.competition).toBeNull();
    });

    test('falls back to Game N when no team info is present', () => {
        expect(parseMatchDisplayInfo({}, 2)).toEqual({
            title: 'Game 3',
            competition: null,
            rawTitle: 'Game 3'
        });
    });
});

describe('detectCodingFormat', () => {
    test('returns none with zero counts when events are empty or missing', () => {
        expect(detectCodingFormat({ events: [] })).toEqual({
            format: 'none',
            recognizedCount: 0,
            totalCount: 0,
            coveragePct: 0
        });
        expect(detectCodingFormat({})).toEqual({
            format: 'none',
            recognizedCount: 0,
            totalCount: 0,
            coveragePct: 0
        });
    });

    test('returns external when < 15% of events match canonical codes (noisy Hudl export with stray GOAL/SHOT)', () => {
        const customEvents = Array.from({ length: 18 }, (_, i) => ({
            event: `TIGERS Attacking Transition ${i + 1}`,
            timeMs: (i + 1) * 1000,
            labels: [{ group: 'Zone', text: 'PG A50' }]
        }));
        const events = [
            ...customEvents,
            { event: 'TIGERS SHOT', timeMs: 19000 },
            { event: 'FIRE GOAL', timeMs: 20000 }
        ];
        expect(detectCodingFormat({ events })).toEqual({
            format: 'external',
            recognizedCount: 2,
            totalCount: 20,
            coveragePct: 10
        });
    });

    test('returns partially-mapped across the 15%–74% coverage band', () => {
        const makeMixed = (recognized, total) => [
            ...Array.from({ length: recognized }, (_, i) => ({ event: 'FIRE CE', timeMs: i * 1000 })),
            ...Array.from({ length: total - recognized }, (_, i) => ({ event: `Custom Label ${i}`, timeMs: (recognized + i) * 1000 }))
        ];

        expect(detectCodingFormat({ events: makeMixed(3, 20) })).toEqual({
            format: 'partially-mapped',
            recognizedCount: 3,
            totalCount: 20,
            coveragePct: 15
        });
        expect(detectCodingFormat({ events: makeMixed(10, 20) })).toEqual({
            format: 'partially-mapped',
            recognizedCount: 10,
            totalCount: 20,
            coveragePct: 50
        });
        expect(detectCodingFormat({ events: makeMixed(74, 100) })).toEqual({
            format: 'partially-mapped',
            recognizedCount: 74,
            totalCount: 100,
            coveragePct: 74
        });
    });

    test('returns full-zones when >= 75% recognized and >= 50% of possession/transition events carry zones', () => {
        expect(detectCodingFormat({
            events: [
                { event: 'Q1', timeMs: 0 },
                { event: 'FIRE BS2', timeMs: 1000 },
                { event: 'FIRE BW3', timeMs: 2000 },
                { event: 'FIRE CE', timeMs: 3000 }
            ]
        })).toEqual({
            format: 'full-zones',
            recognizedCount: 4,
            totalCount: 4,
            coveragePct: 100
        });

        // Single possession event that is zonal (1/1) still qualifies
        expect(detectCodingFormat({
            events: [{ event: 'FIRE BS2', timeMs: 1000 }, { event: 'FIRE CE', timeMs: 2000 }]
        })).toEqual({
            format: 'full-zones',
            recognizedCount: 2,
            totalCount: 2,
            coveragePct: 100
        });
    });

    test('returns basic-tags when >= 75% recognized without meaningful zone coverage (single stray BS1 ignored)', () => {
        expect(detectCodingFormat({
            events: [{ event: 'FIRE A25E', timeMs: 1000 }, { event: 'HCM SHOT', timeMs: 2000 }]
        })).toEqual({
            format: 'basic-tags',
            recognizedCount: 2,
            totalCount: 2,
            coveragePct: 100
        });

        const basicWithStrayZone = [
            { event: 'FIRE BS1', timeMs: 1000 },
            ...Array.from({ length: 5 }, (_, i) => ({ event: 'FIRE BS', timeMs: (i + 2) * 1000 })),
            ...Array.from({ length: 4 }, (_, i) => ({ event: 'HCM BW', timeMs: (i + 7) * 1000 }))
        ];
        expect(detectCodingFormat({ events: basicWithStrayZone })).toEqual({
            format: 'basic-tags',
            recognizedCount: 10,
            totalCount: 10,
            coveragePct: 100
        });
    });

    test('handles malformed and untrusted event entries safely without throwing', () => {
        expect(detectCodingFormat({
            events: [
                null,
                { event: 123, timeMs: 1000 },
                { event: '<script>alert(1)</script>', timeMs: 2000 }
            ]
        })).toEqual({
            format: 'external',
            recognizedCount: 0,
            totalCount: 3,
            coveragePct: 0
        });
    });
});
