/**
 * @jest-environment jsdom
 */
import { renderClipDetailPanel } from '../../../src/components/ui/clipDetailPanel.js';

describe('clipDetailPanel', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
    });

    test('renders empty prompt when no item is selected', () => {
        const container = document.createElement('div');
        renderClipDetailPanel(container, null);
        expect(container.textContent).toMatch(/Select/i);
    });

    test('renders title, badges, timing, detail strip, and action buttons with XSS escaping', () => {
        const container = document.createElement('div');
        const onReplay = jest.fn();
        renderClipDetailPanel(container, {
            title: '<script>alert(1)</script>Fire CE',
            badges: [{ text: 'Counter', tone: 'warning', icon: '⚡' }],
            metaText: 'Starts 00:50 (-18s)',
            detailText: '01:00 BW1 -> 01:08 CE',
            actions: [
                { id: 'replay-action', label: 'Replay', iconClass: 'fas fa-rotate-left', onClick: onReplay }
            ]
        });

        expect(container.querySelector('script')).toBeNull();
        expect(container.textContent).toContain('<script>alert(1)</script>Fire CE');
        expect(container.textContent).toContain('Counter');
        expect(container.textContent).toContain('Starts 00:50 (-18s)');
        expect(container.textContent).toContain('01:00 BW1 -> 01:08 CE');

        container.querySelector('#replay-action').click();
        expect(onReplay).toHaveBeenCalledTimes(1);
    });
});
