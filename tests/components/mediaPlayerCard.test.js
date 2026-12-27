import { createMediaPlayerCard } from '../../src/components/ui/mediaPlayerCard.js';
import { computeReviewActionVisibility } from '../../src/js/videoSourceManager.js';

describe('createMediaPlayerCard', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
        window.HTMLMediaElement.prototype.play = jest.fn(() => Promise.resolve());
        window.HTMLMediaElement.prototype.load = jest.fn();
    });

    test('renders File, URL, hidden clear button, and optional 10s transport steps', () => {
        const card = createMediaPlayerCard({
            videoId: 'video-player',
            showTenSecondSteps: true
        });
        document.body.appendChild(card);

        expect(card.querySelector('#btn-attach-file')).not.toBeNull();
        expect(card.querySelector('#btn-toggle-url')).not.toBeNull();
        expect(card.querySelector('#btn-clear-video').classList.contains('hidden')).toBe(true);
        expect(card.querySelector('#video-player')).toBe(card.videoEl);
        expect(card.querySelector('#rewind-10s')).not.toBeNull();
        expect(card.querySelector('#forward-10s')).not.toBeNull();
    });

    test('loads valid https URL, updates filename, shows clear button, and invokes onUrlSubmit', () => {
        const onUrlSubmit = jest.fn();
        const card = createMediaPlayerCard({ onUrlSubmit });
        document.body.appendChild(card);

        card.querySelector('#btn-toggle-url').click();
        expect(card.querySelector('#video-url-bar').classList.contains('hidden')).toBe(false);

        const input = card.querySelector('#video-url-input');
        input.value = 'https://example.com/matches/final.mp4';
        card.querySelector('#btn-load-url').click();

        expect(card.videoEl.src).toContain('https://example.com/matches/final.mp4');
        expect(card.querySelector('#video-filename').textContent).toBe('cloud: final.mp4');
        expect(card.querySelector('#btn-clear-video').classList.contains('hidden')).toBe(false);
        expect(card.querySelector('#video-empty-overlay').classList.contains('hidden')).toBe(true);
        expect(card.querySelector('#video-url-bar').classList.contains('hidden')).toBe(true);
        expect(onUrlSubmit).toHaveBeenCalledWith('https://example.com/matches/final.mp4', expect.objectContaining({ valid: true }));
    });

    test('rejects invalid or javascript: URL without setting src or calling onUrlSubmit', () => {
        const onUrlSubmit = jest.fn();
        const card = createMediaPlayerCard({ onUrlSubmit });
        document.body.appendChild(card);

        card.querySelector('#btn-toggle-url').click();
        const input = card.querySelector('#video-url-input');
        input.value = 'javascript:alert(1)';
        card.querySelector('#btn-load-url').click();

        const errorEl = card.querySelector('#video-url-error');
        expect(errorEl.classList.contains('hidden')).toBe(false);
        expect(errorEl.textContent).toMatch(/http or https/i);
        expect(card.videoEl.getAttribute('src')).toBeNull();
        expect(onUrlSubmit).not.toHaveBeenCalled();
    });

    test('clear button detaches video, resets header label, and invokes onClear', () => {
        const onClear = jest.fn();
        const card = createMediaPlayerCard({ onClear });
        document.body.appendChild(card);

        card.setVideoUrl('https://example.com/clip.mp4', { autoPlay: false });
        expect(card.querySelector('#btn-clear-video').classList.contains('hidden')).toBe(false);

        card.querySelector('#btn-clear-video').click();

        expect(card.videoEl.getAttribute('src')).toBeNull();
        expect(card.querySelector('#video-filename').textContent).toBe('No video attached');
        expect(card.querySelector('#btn-clear-video').classList.contains('hidden')).toBe(true);
        expect(card.querySelector('#video-empty-overlay').classList.contains('hidden')).toBe(false);
        expect(onClear).toHaveBeenCalledTimes(1);
    });
});

describe('computeReviewActionVisibility', () => {
    test('hides presentation, sweep, align, addTag, and container when counts are 0 and no video loaded', () => {
        expect(computeReviewActionVisibility({
            favoriteCount: 0,
            unlabelledCount: 0,
            presentationActive: false,
            sweepActive: false,
            canAlign: false,
            isTaggingMode: false
        })).toEqual({
            showPresentation: false,
            showSweep: false,
            showAlign: false,
            showAddTag: false,
            showBar: false
        });
    });

    test('keeps active presentation or sweep visible even if count drops to 0', () => {
        const vis = computeReviewActionVisibility({
            favoriteCount: 0,
            unlabelledCount: 0,
            presentationActive: true,
            sweepActive: false,
            canAlign: false,
            isTaggingMode: false
        });
        expect(vis.showPresentation).toBe(true);
        expect(vis.showSweep).toBe(false);
        expect(vis.showBar).toBe(true);
    });

    test('shows align and addTag when video is ready and hides addTag in tagging mode', () => {
        const review = computeReviewActionVisibility({
            favoriteCount: 2,
            unlabelledCount: 4,
            presentationActive: false,
            sweepActive: false,
            canAlign: true,
            isTaggingMode: false
        });
        expect(review).toEqual({
            showPresentation: true,
            showSweep: true,
            showAlign: true,
            showAddTag: true,
            showBar: true
        });

        const tagging = computeReviewActionVisibility({
            favoriteCount: 0,
            unlabelledCount: 0,
            presentationActive: false,
            sweepActive: false,
            canAlign: true,
            isTaggingMode: true
        });
        expect(tagging.showAlign).toBe(true);
        expect(tagging.showAddTag).toBe(false);
        expect(tagging.showBar).toBe(true);
    });
});
