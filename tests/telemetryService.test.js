import {
    SENTRY_DSN,
    shouldEnableTelemetry,
    initTelemetry,
    trackView,
    trackUsage,
    resetTelemetryForTests
} from '../src/services/telemetryService.js';

describe('telemetryService', () => {
    beforeEach(() => {
        resetTelemetryForTests();
    });

    describe('shouldEnableTelemetry', () => {
        test('disables telemetry on localhost, 127.0.0.1, and file protocol', () => {
            expect(shouldEnableTelemetry({ protocol: 'http:', hostname: 'localhost', search: '', hash: '' })).toBe(false);
            expect(shouldEnableTelemetry({ protocol: 'http:', hostname: '127.0.0.1', search: '', hash: '' })).toBe(false);
            expect(shouldEnableTelemetry({ protocol: 'http:', hostname: '::1', search: '', hash: '' })).toBe(false);
            expect(shouldEnableTelemetry({ protocol: 'file:', hostname: '', search: '', hash: '' })).toBe(false);
        });

        test('disables telemetry when mock query param is present in search or hash', () => {
            expect(shouldEnableTelemetry({
                protocol: 'https:',
                hostname: 'matchlib.github.io',
                search: '?game=sample-game&mock=sample',
                hash: ''
            })).toBe(false);

            expect(shouldEnableTelemetry({
                protocol: 'https:',
                hostname: 'matchlib.github.io',
                search: '',
                hash: '#event-capture?mock=active'
            })).toBe(false);
        });

        test('enables telemetry on production host without mock params', () => {
            expect(shouldEnableTelemetry({
                protocol: 'https:',
                hostname: 'matchlib.github.io',
                search: '',
                hash: '#event-capture'
            })).toBe(true);
        });
    });

    describe('initTelemetry', () => {
        test('initializes Sentry with tracing and without session replay or PII', () => {
            const init = jest.fn();
            const setTag = jest.fn();
            const tracingIntegration = { name: 'BrowserTracing' };
            const browserTracingIntegration = jest.fn(() => tracingIntegration);
            const mockSentry = { init, setTag, browserTracingIntegration };
            const prodLocation = {
                protocol: 'https:',
                hostname: 'matchlib.github.io',
                search: '',
                hash: '#saved-games'
            };

            const started = initTelemetry({
                sentry: mockSentry,
                location: prodLocation,
                surface: 'main'
            });

            expect(started).toBe(true);
            expect(init).toHaveBeenCalledTimes(1);
            expect(init).toHaveBeenCalledWith({
                dsn: SENTRY_DSN,
                environment: 'production',
                sendDefaultPii: false,
                tracesSampleRate: 1.0,
                integrations: [tracingIntegration]
            });
            expect(setTag).toHaveBeenCalledWith('app.surface', 'main');

            // Second call is idempotent
            expect(initTelemetry({ sentry: mockSentry, location: prodLocation })).toBe(false);
            expect(init).toHaveBeenCalledTimes(1);
        });

        test('skips initialization when telemetry is disabled or Sentry SDK is absent', () => {
            const init = jest.fn();
            expect(initTelemetry({
                sentry: { init },
                location: { protocol: 'http:', hostname: 'localhost', search: '', hash: '' }
            })).toBe(false);
            expect(init).not.toHaveBeenCalled();

            expect(initTelemetry({
                sentry: undefined,
                location: { protocol: 'https:', hostname: 'matchlib.github.io', search: '', hash: '' }
            })).toBe(false);
        });
    });

    describe('trackView and trackUsage', () => {
        test('records view tag and breadcrumb on production', () => {
            const setTag = jest.fn();
            const addBreadcrumb = jest.fn();
            const startSpan = jest.fn((_opts, cb) => cb());
            const mockSentry = { setTag, addBreadcrumb, startSpan };
            const prodLocation = {
                protocol: 'https:',
                hostname: 'matchlib.github.io',
                search: '',
                hash: '#event-capture'
            };

            trackView('EventCapture', { sentry: mockSentry, location: prodLocation });
            expect(setTag).toHaveBeenCalledWith('app.view', 'EventCapture');
            expect(addBreadcrumb).toHaveBeenCalledWith({
                category: 'navigation',
                message: 'EventCapture',
                level: 'info'
            });

            const tracked = trackUsage('xml_exported', { source: 'saved_games' }, {
                sentry: mockSentry,
                location: prodLocation
            });
            expect(tracked).toBe(true);
            expect(startSpan).toHaveBeenCalledWith(
                { name: 'usage.xml_exported', op: 'ui.action', attributes: { source: 'saved_games' } },
                expect.any(Function)
            );
        });

        test('never throws if Sentry throws', () => {
            const brokenSentry = {
                addBreadcrumb: () => { throw new Error('boom'); },
                startSpan: () => { throw new Error('boom'); }
            };
            const prodLocation = {
                protocol: 'https:',
                hostname: 'matchlib.github.io',
                search: '',
                hash: ''
            };

            expect(() => trackUsage('match_completed', {}, {
                sentry: brokenSentry,
                location: prodLocation
            })).not.toThrow();
        });
    });
});
