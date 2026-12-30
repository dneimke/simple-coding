import { convertGameEvents, previewGameConversion } from '../../src/utils/sportscodeConverter.js';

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

describe('previewGameConversion', () => {
    test('returns accurate counts and caps distinct unmapped labels at 5 with totalUnmappedTypes', () => {
        const game = {
            teams: 'Thunder vs Blaze',
            teamCodes: ['THUNDER', 'BLAZE'],
            events: [
                { event: 'THUNDER BS2', timeMs: 1000 },
                { event: 'THUNDER CE', timeMs: 2000 },
                { event: 'Custom Press 1', timeMs: 3000 },
                { event: 'Custom Press 1', timeMs: 4000 },
                { event: 'Custom Press 2', timeMs: 5000 },
                { event: 'Outlet Shape', timeMs: 6000 },
                { event: 'Counter Setup', timeMs: 7000 },
                { event: 'High Line', timeMs: 8000 },
                { event: 'Trap Right', timeMs: 9000 },
                { event: 'Switch Play', timeMs: 10000 }
            ]
        };

        const preview = previewGameConversion(game);
        expect(preview).toEqual({
            converted: true,
            originalCount: 10,
            mappedCount: 2,
            droppedCount: 8,
            unmappedLabels: [
                'Custom Press 1',
                'Custom Press 2',
                'Outlet Shape',
                'Counter Setup',
                'High Line'
            ],
            totalUnmappedTypes: 7,
            hasZones: true
        });
        expect(game.events).toHaveLength(10);
    });

    test('returns droppedCount: 0 and empty unmappedLabels when 100% of events map cleanly', () => {
        const game = {
            teams: 'Tigers vs Falcons',
            teamCodes: ['TIGERS', 'FALCONS'],
            events: [
                { event: 'Quarter 1', timeMs: 0 },
                { event: 'TIGERS Circle Entry', timeMs: 15000 },
                { event: 'TIGERS Field Shot', timeMs: 20000 }
            ]
        };

        const preview = previewGameConversion(game);
        expect(preview.converted).toBe(true);
        expect(preview.droppedCount).toBe(0);
        expect(preview.unmappedLabels).toEqual([]);
        expect(preview.totalUnmappedTypes).toBe(0);
    });

    test('returns converted: false for unconvertible games and preserves untrusted label text safely', () => {
        expect(previewGameConversion({
            teams: 'Custom Match',
            events: [{ event: 'Unmapped Only', timeMs: 1000 }]
        })).toEqual({
            converted: false,
            reason: 'Could not recognize these event labels automatically.'
        });

        const xssLabel = '<img src=x onerror=alert(1)>';
        const mixed = previewGameConversion({
            teams: 'Thunder vs Blaze',
            teamCodes: ['THUNDER', 'BLAZE'],
            events: [
                { event: 'THUNDER SHOT', timeMs: 1000 },
                { event: xssLabel, timeMs: 2000 }
            ]
        });
        expect(mixed.converted).toBe(true);
        expect(mixed.droppedCount).toBe(1);
        expect(mixed.unmappedLabels).toEqual([xssLabel]);
    });
});
