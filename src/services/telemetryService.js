export const SENTRY_DSN = 'https://bccfa54566cb7262fa9dd884810d6510@o4510945571045376.ingest.de.sentry.io/4512671398756432';

const LOCAL_HOSTNAMES = new Set(['', 'localhost', '127.0.0.1', '::1', '[::1]', '0.0.0.0']);

let initialized = false;

function getDefaultLocation() {
    return typeof window !== 'undefined' ? window.location : null;
}

function getDefaultSentry(override) {
    if (override !== undefined) return override;
    return typeof globalThis !== 'undefined' ? globalThis.Sentry : undefined;
}

/**
 * Determine whether browser telemetry should be active for the current location.
 * Disabled on local dev servers, file URLs, and ?mock= test/visual-proof runs.
 * @param {Location|{protocol?: string, hostname?: string, search?: string, hash?: string}|null} [locationLike]
 * @returns {boolean}
 */
export function shouldEnableTelemetry(locationLike = getDefaultLocation()) {
    if (!locationLike) return false;
    const protocol = String(locationLike.protocol || '').toLowerCase();
    const hostname = String(locationLike.hostname || '').toLowerCase();
    if (protocol === 'file:' || LOCAL_HOSTNAMES.has(hostname)) {
        return false;
    }

    const search = String(locationLike.search || '');
    const hash = String(locationLike.hash || '');
    if (/(?:[?&])mock=/.test(search) || /(?:[?&])mock=/.test(hash)) {
        return false;
    }

    return true;
}

/**
 * Initialize Sentry browser monitoring (errors + tracing, no session replay).
 * Safe no-op when offline, blocked by ad-blockers, or running locally.
 * @param {{ sentry?: any, location?: any, surface?: string }} [options]
 * @returns {boolean}
 */
export function initTelemetry({ sentry, location = getDefaultLocation(), surface } = {}) {
    if (initialized) return false;
    if (!shouldEnableTelemetry(location)) return false;

    const sdk = getDefaultSentry(sentry);
    if (!sdk || typeof sdk.init !== 'function') return false;

    try {
        const integrations = typeof sdk.browserTracingIntegration === 'function'
            ? [sdk.browserTracingIntegration()]
            : [];

        sdk.init({
            dsn: SENTRY_DSN,
            environment: 'production',
            sendDefaultPii: false,
            tracesSampleRate: 1.0,
            integrations
        });

        if (surface && typeof sdk.setTag === 'function') {
            sdk.setTag('app.surface', surface);
        }

        initialized = true;
        return true;
    } catch {
        return false;
    }
}

/**
 * Record active view navigation as a tag + breadcrumb for error context.
 * @param {string} viewName
 * @param {{ sentry?: any, location?: any }} [options]
 */
export function trackView(viewName, { sentry, location = getDefaultLocation() } = {}) {
    if (!viewName || !shouldEnableTelemetry(location)) return;
    const sdk = getDefaultSentry(sentry);
    if (!sdk) return;

    try {
        sdk.setTag?.('app.view', viewName);
        sdk.addBreadcrumb?.({
            category: 'navigation',
            message: viewName,
            level: 'info'
        });
    } catch {
        // Never disrupt live coding or review flows
    }
}

/**
 * Record a lightweight, anonymous product usage milestone span + breadcrumb.
 * @param {string} eventName
 * @param {Record<string, string|number|boolean>} [attributes]
 * @param {{ sentry?: any, location?: any }} [options]
 * @returns {boolean}
 */
export function trackUsage(eventName, attributes = {}, { sentry, location = getDefaultLocation() } = {}) {
    if (!eventName || !shouldEnableTelemetry(location)) return false;
    const sdk = getDefaultSentry(sentry);
    if (!sdk) return false;

    try {
        sdk.addBreadcrumb?.({
            category: 'usage',
            message: eventName,
            data: attributes,
            level: 'info'
        });

        if (typeof sdk.startSpan === 'function') {
            sdk.startSpan({ name: `usage.${eventName}`, op: 'ui.action', attributes }, () => {});
        }

        return true;
    } catch {
        return false;
    }
}

export function resetTelemetryForTests() {
    initialized = false;
}
