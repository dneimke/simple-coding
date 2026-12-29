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
    test('returns none when events are empty or missing', () => {
        expect(detectCodingFormat({ events: [] })).toBe('none');
        expect(detectCodingFormat({})).toBe('none');
    });

    test('returns full-zones when BS1-BS4 or BW1-BW4 events are present', () => {
        expect(detectCodingFormat({
            events: [{ event: 'FIRE BS2', timeMs: 1000 }, { event: 'FIRE CE', timeMs: 2000 }]
        })).toBe('full-zones');
    });

    test('returns basic-tags when canonical simple events exist without zone coordinates', () => {
        expect(detectCodingFormat({
            events: [{ event: 'FIRE A25E', timeMs: 1000 }, { event: 'HCM SHOT', timeMs: 2000 }]
        })).toBe('basic-tags');
    });

    test('returns external when events use non-canonical external labels even if labels mention A50', () => {
        expect(detectCodingFormat({
            events: [
                { event: 'Period 1 Start', timeMs: 1000 },
                { event: 'TIGERS Attacking Transition', timeMs: 5000, labels: [{ group: 'Zone', text: 'PG A50' }] }
            ]
        })).toBe('external');
    });
});
