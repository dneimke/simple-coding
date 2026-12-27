/**
 * @jest-environment jsdom
 */
import { createMediaPlayerCard, createVideoTransportBar } from '../../../src/components/ui/mediaPlayerCard.js';

describe('mediaPlayerCard', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
        HTMLMediaElement.prototype.play = jest.fn(() => Promise.resolve());
        HTMLMediaElement.prototype.load = jest.fn();
    });

    test('renders dark media card with empty overlay and bottom transport bar', () => {
        const card = createMediaPlayerCard();
        document.body.append(card);

        expect(card.querySelector('#video-empty-overlay')).not.toBeNull();
        expect(card.querySelector('#video-transport-bar')).not.toBeNull();
        expect(card.querySelector('[data-speed="1"]')?.classList.contains('is-active')).toBe(true);
    });

    test('rejects invalid/unsafe video URLs with an error message and does not set video src', () => {
        const card = createMediaPlayerCard();
        document.body.append(card);

        card.querySelector('[data-trigger-url]').click();
        const input = card.querySelector('#video-url-input');
        input.value = 'javascript:alert(1)';
        card.querySelector('#btn-load-url').click();

        expect(card.videoEl.getAttribute('src')).toBeNull();
        const err = card.querySelector('#video-url-error');
        expect(err?.classList.contains('hidden')).toBe(false);
        expect(err?.textContent).toMatch(/http or https/i);
    });

    test('accepts valid https video URL, hides empty overlay, and updates filename', () => {
        const card = createMediaPlayerCard();
        document.body.append(card);

        card.querySelector('[data-trigger-url]').click();
        const input = card.querySelector('#video-url-input');
        input.value = 'https://example.com/match-half1.mp4';
        card.querySelector('#btn-load-url').click();

        expect(card.videoEl.getAttribute('src')).toBe('https://example.com/match-half1.mp4');
        expect(card.querySelector('#video-empty-overlay')?.classList.contains('hidden')).toBe(true);
        expect(card.querySelector('#video-filename')?.textContent).toContain('match-half1.mp4');
    });

    test('transport bar wires -5s/+5s, replay, and playback speed buttons', () => {
        const videoEl = document.createElement('video');
        Object.defineProperty(videoEl, 'duration', { value: 120, configurable: true });
        videoEl.currentTime = 30;
        const onReplay = jest.fn();

        const bar = createVideoTransportBar(videoEl, { onReplay });
        document.body.append(bar);

        bar.querySelector('#back-5s').click();
        expect(videoEl.currentTime).toBe(25);

        bar.querySelector('#fwd-5s').click();
        expect(videoEl.currentTime).toBe(30);

        bar.querySelector('[data-speed="1.5"]').click();
        expect(videoEl.playbackRate).toBe(1.5);
        expect(bar.querySelector('[data-speed="1.5"]').classList.contains('is-active')).toBe(true);

        bar.querySelector('#replay-btn').click();
        expect(onReplay).toHaveBeenCalledTimes(1);
    });

    test('card replay button seeks to active entry seekSeconds', () => {
        const card = createMediaPlayerCard({
            getActiveEntry: () => ({ id: 'e1', seekSeconds: 42 })
        });
        document.body.append(card);

        card.querySelector('#replay-btn').click();
        expect(card.videoEl.currentTime).toBe(42);
    });
});
