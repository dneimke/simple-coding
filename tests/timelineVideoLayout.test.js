/**
 * @jest-environment jsdom
 */

import fs from 'fs';
import path from 'path';
import { updateFabVisibility, updateReviewActiveStrip, buildReviewStripConfig } from '../src/js/timeline-video.js';

describe('Match Review context-aware toolbar and layout', () => {
    beforeEach(() => {
        document.body.innerHTML = `
            <div class="review-video-toolbar">
                <button id="presentation-mode" type="button">Presentation</button>
                <button id="label-sweep-btn" type="button">Sweep</button>
                <div id="video-transport-controls" class="review-video-transport hidden">
                    <button id="rewind-10s" type="button">-10s</button>
                    <button id="rewind-5s" type="button">-5s</button>
                    <button id="forward-5s" type="button">+5s</button>
                    <button id="forward-10s" type="button">+10s</button>
                    <div class="segmented" role="group" aria-label="Playback speed">
                        <button id="speed-1x" type="button" class="is-active">1x</button>
                        <button id="speed-15x" type="button">1.5x</button>
                        <button id="speed-2x" type="button">2x</button>
                    </div>
                </div>
                <div class="review-video-actions">
                    <button id="align-video-btn" type="button" class="hidden">Align Video</button>
                    <button id="add-event-fab" type="button" class="hidden">Add tag</button>
                    <button id="attach-video-btn" type="button" class="hidden">Attach Video</button>
                </div>
            </div>
            <video id="video-player"></video>
        `;
    });

    test('keeps bottom transport bar visible while hiding duplicate attach button when no video is attached', () => {
        const video = document.getElementById('video-player');
        Object.defineProperty(video, 'readyState', { value: 0, configurable: true });

        updateFabVisibility();

        expect(document.getElementById('video-transport-controls').classList.contains('hidden')).toBe(false);
        expect(document.getElementById('attach-video-btn').classList.contains('hidden')).toBe(true);
        expect(document.getElementById('align-video-btn').classList.contains('hidden')).toBe(true);
        expect(document.getElementById('add-event-fab').classList.contains('hidden')).toBe(true);
        expect(document.getElementById('presentation-mode').classList.contains('hidden')).toBe(false);
        expect(document.getElementById('label-sweep-btn').classList.contains('hidden')).toBe(false);
    });

    test('shows transport controls and attach button once a video source is attached', () => {
        const video = document.getElementById('video-player');
        video.setAttribute('src', 'https://example.com/match.mp4');
        Object.defineProperty(video, 'readyState', { value: 2, configurable: true });

        updateFabVisibility();

        expect(document.getElementById('video-transport-controls').classList.contains('hidden')).toBe(false);
        expect(document.getElementById('attach-video-btn').classList.contains('hidden')).toBe(false);
    });

    test('re-hides attach button when video source is removed or empty while keeping bottom transport bar consistent', () => {
        const video = document.getElementById('video-player');
        video.setAttribute('src', 'https://example.com/match.mp4');
        Object.defineProperty(video, 'readyState', { value: 2, configurable: true });
        updateFabVisibility();
        expect(document.getElementById('video-transport-controls').classList.contains('hidden')).toBe(false);

        video.removeAttribute('src');
        Object.defineProperty(video, 'readyState', { value: 0, configurable: true });
        updateFabVisibility();

        expect(document.getElementById('video-transport-controls').classList.contains('hidden')).toBe(false);
        expect(document.getElementById('attach-video-btn').classList.contains('hidden')).toBe(true);
    });

    test('timeline-video.html places back link in heading, uses bottom transport bar with active detail strip, and unifies filter bar', () => {
        const htmlPath = path.resolve(process.cwd(), 'src/timeline-video.html');
        const html = fs.readFileSync(htmlPath, 'utf8');
        const doc = new DOMParser().parseFromString(html, 'text/html');

        const heading = doc.querySelector('.review-heading');
        const exitBtn = doc.getElementById('save-and-exit-btn');
        const titleEl = doc.getElementById('review-game-title');
        expect(heading.contains(exitBtn)).toBe(true);
        expect(exitBtn.compareDocumentPosition(titleEl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

        const transport = doc.getElementById('video-transport-controls');
        expect(transport).not.toBeNull();
        expect(transport.classList.contains('media-transport-bar')).toBe(true);
        expect(transport.contains(doc.getElementById('review-replay-btn'))).toBe(true);
        expect(transport.contains(doc.getElementById('rewind-10s'))).toBe(true);
        expect(transport.contains(doc.getElementById('speed-1x'))).toBe(true);
        expect(doc.getElementById('review-active-strip')).not.toBeNull();

        const filterBar = doc.querySelector('#timeline-filters .review-filter-bar');
        expect(filterBar).not.toBeNull();
        expect(filterBar.contains(doc.getElementById('show-all-events'))).toBe(true);
        expect(filterBar.contains(doc.getElementById('filter-dropdown-button'))).toBe(true);
        expect(doc.getElementById('review-active-strip')).not.toBeNull();
    });

    test('updateReviewActiveStrip hides strip when no game is loaded', () => {
        document.body.innerHTML += '<div id="review-active-strip"></div>';
        updateReviewActiveStrip();
        expect(document.getElementById('review-active-strip').classList.contains('hidden')).toBe(true);
    });

    test('buildReviewStripConfig formats event title, badges, lead/lag, note, and actions', () => {
        const config = buildReviewStripConfig({
            id: 'ev-1',
            event: 'Fire shot',
            timeMs: 45000,
            lead: 10,
            lag: 5,
            labels: [
                { group: 'Outcome', text: 'Goal' },
                { group: 'Zone', text: '1' },
                { group: 'Origin', text: 'Counter' },
                { group: 'Extra', text: 'Tag' }
            ],
            note: 'Great finish'
        });

        expect(config.title).toBe('Fire shot');
        expect(config.badges).toHaveLength(3);
        expect(config.metaText).toContain('00:45');
        expect(config.metaText).toContain('Lead 10s / Lag 5s');
        expect(config.detailText).toContain('Goal');
        expect(config.actions.map((a) => a.label)).toEqual(['Replay', 'Bookmark', 'Edit']);
        expect(() => config.actions[2].onClick()).not.toThrow();
    });
});
