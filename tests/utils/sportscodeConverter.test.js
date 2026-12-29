import { convertGameEvents } from '../../src/utils/sportscodeConverter.js';

describe('convertGameEvents', () => {
    test('converts Sportscode/Hudl matrix labels non-destructively into Basic tags when no zones exist', () => {
        const game = {
            teams: 'Tigers vs Falcons',
            teamCodes: ['TIGERS', 'FALCONS'],
            events: [
                { event: 'Quarter 1', timeMs: 0 },
                { event: 'TIGERS Circle Entry', timeMs: 15000 },
                { event: 'TIGERS Field Shot', timeMs: 20000 }
            ]
        };

        const result = convertGameEvents(game);
        expect(result.converted).toBe(true);
        expect(result.hasZones).toBe(false);
        expect(result.originalEvents).toHaveLength(3);
        expect(result.events.some(e => e.event === 'Q1')).toBe(true);
        expect(result.events.some(e => e.event === 'TIGERS CE')).toBe(true);
        expect(result.events.some(e => e.event === 'TIGERS SHOT')).toBe(true);
    });

    test('detects Full zones when converted events contain zone coordinates (e.g., 16yd Restart -> BS1)', () => {
        const game = {
            teams: 'Fire vs HCM',
            teamCodes: ['FIRE', 'HCM'],
            events: [
                { event: 'FIRE 16yd Restart', timeMs: 10000 },
                { event: 'FIRE Attacking Transition', timeMs: 18000, labels: [{ group: 'Zone', text: 'PG A50' }] },
                { event: 'FIRE Circle Entry', timeMs: 25000 }
            ]
        };

        const result = convertGameEvents(game);
        expect(result.converted).toBe(true);
        expect(result.hasZones).toBe(true);
        expect(result.events.some(e => e.event === 'FIRE BS1')).toBe(true);
        expect(result.events.some(e => e.event === 'FIRE BW3')).toBe(true);
    });

    test('returns converted: false without mutating when labels are unrecognizable', () => {
        const game = {
            teams: 'Custom Match',
            events: [
                { event: 'My Custom Clip 1', timeMs: 5000 },
                { event: 'Another Random Note', timeMs: 10000 }
            ]
        };

        const result = convertGameEvents(game);
        expect(result.converted).toBe(false);
        expect(game.events).toHaveLength(2);
    });
});
