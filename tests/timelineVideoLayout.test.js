/**
 * @jest-environment jsdom
 */

import fs from 'fs';
import path from 'path';
import { updateFabVisibility, updateReviewActiveStrip, buildReviewStripConfig } from '../src/js/timeline-video.js';

describe('Match Review context-aware toolbar and layout', () => {
    beforeEach(() => {
        document.body.innerHTML = `
            <div id="review-workflow-actions" class="review-workflow-actions hidden">
                <button id="presentation-mode" type="button" class="hidden">Presentation</button>
                <button id="label-sweep-btn" type="button" class="hidden">Sweep</button>
                <div class="review-video-actions">
                    <button id="align-video-btn" type="button" class="hidden">Align Video</button>
                    <button id="add-event-fab" type="button" class="hidden">Add tag</button>
                </div>
            </div>
            <div id="video-transport-controls" class="media-transport-bar"></div>
            <video id="video-player"></video>
        `;
    });

    test('hides workflow action bar and all contextual actions when no video is attached and counts are zero', () => {
        const video = document.getElementById('video-player');
        Object.defineProperty(video, 'readyState', { value: 0, configurable: true });

        updateFabVisibility();

        expect(document.getElementById('video-transport-controls').classList.contains('hidden')).toBe(false);
        expect(document.getElementById('align-video-btn').classList.contains('hidden')).toBe(true);
        expect(document.getElementById('add-event-fab').classList.contains('hidden')).toBe(true);
        expect(document.getElementById('presentation-mode').classList.contains('hidden')).toBe(true);
        expect(document.getElementById('label-sweep-btn').classList.contains('hidden')).toBe(true);
        expect(document.getElementById('review-workflow-actions').classList.contains('hidden')).toBe(true);
    });

    test('keeps bottom transport bar visible once a video source is attached', () => {
        const video = document.getElementById('video-player');
        video.setAttribute('src', 'https://example.com/match.mp4');
        Object.defineProperty(video, 'readyState', { value: 2, configurable: true });

        updateFabVisibility();

        expect(document.getElementById('video-transport-controls').classList.contains('hidden')).toBe(false);
    });

    test('timeline-video.html places back link in heading, moves workflow actions above media card slot, and unifies filter bar', () => {
        const htmlPath = path.resolve(process.cwd(), 'src/timeline-video.html');
        const html = fs.readFileSync(htmlPath, 'utf8');
        const doc = new DOMParser().parseFromString(html, 'text/html');

        const heading = doc.querySelector('.review-heading');
        const exitBtn = doc.getElementById('save-and-exit-btn');
        const titleEl = doc.getElementById('review-game-title');
        expect(heading.contains(exitBtn)).toBe(true);
        expect(exitBtn.compareDocumentPosition(titleEl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

        const workflowBar = doc.getElementById('review-workflow-actions');
        const mediaSlot = doc.getElementById('review-media-card-slot');
        expect(workflowBar).not.toBeNull();
        expect(mediaSlot).not.toBeNull();
        expect(workflowBar.compareDocumentPosition(mediaSlot) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(workflowBar.contains(doc.getElementById('presentation-mode'))).toBe(true);
        expect(workflowBar.contains(doc.getElementById('label-sweep-btn'))).toBe(true);
        expect(workflowBar.contains(doc.getElementById('align-video-btn'))).toBe(true);
        expect(workflowBar.contains(doc.getElementById('add-event-fab'))).toBe(true);
        expect(doc.getElementById('attach-video-btn')).toBeNull();
        expect(doc.getElementById('attach-video-modal')).toBeNull();
        expect(doc.getElementById('review-active-strip')).not.toBeNull();

        const filterBar = doc.querySelector('#timeline-filters .review-filter-bar');
        expect(filterBar).not.toBeNull();
        expect(filterBar.contains(doc.getElementById('show-all-events'))).toBe(true);
        expect(filterBar.contains(doc.getElementById('filter-dropdown-button'))).toBe(true);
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
