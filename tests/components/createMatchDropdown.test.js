import fs from 'fs';
import path from 'path';
import { initCreateMatchDropdown } from '../../src/components/ui/createMatchDropdown.js';

describe('Matches Home Quick-Start & Import/File Menu', () => {
    let container;

    beforeEach(() => {
        const filePath = path.resolve(process.cwd(), 'src/index.html');
        const html = fs.readFileSync(filePath, 'utf8');
        const parser = new DOMParser();
        container = parser.parseFromString(html, 'text/html');
    });

    test('renders 1-tap Live Match and Tag Video Quick-Start actions above the match list', () => {
        const strip = container.querySelector('#saved-games-view .quick-start-strip');
        expect(strip).not.toBeNull();

        const liveMatchBtn = strip.querySelector('#startLiveMatchButton');
        const tagVideoBtn = strip.querySelector('#codeFromVideoButton');

        expect(liveMatchBtn).not.toBeNull();
        expect(liveMatchBtn.getAttribute('href')).toBe('#event-capture');
        expect(liveMatchBtn.textContent).toContain('Live Match');

        expect(tagVideoBtn).not.toBeNull();
        expect(tagVideoBtn.getAttribute('href')).toBe('timeline-video.html?new=video');
        expect(tagVideoBtn.textContent).toContain('Tag Video');
    });

    test('renders a secondary Import / File dropdown menu with plain-English file actions', () => {
        const trigger = container.querySelector('#createMatchDropdownButton');
        expect(trigger).not.toBeNull();
        expect(trigger.textContent).toContain('Import');
        expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
        expect(trigger.getAttribute('aria-expanded')).toBe('false');

        const menu = container.querySelector('#createMatchMenu');
        expect(menu).not.toBeNull();
        expect(menu.getAttribute('role')).toBe('menu');
        expect(menu.classList.contains('hidden')).toBe(true);

        const importItem = menu.querySelector('#importXmlButton');
        const reportItem = menu.querySelector('#reportFromXmlButton');

        expect(importItem).not.toBeNull();
        expect(importItem.textContent).toContain('Import Match File');

        expect(reportItem).not.toBeNull();
        expect(reportItem.textContent).toContain('Match Report from File');
    });

    describe('Interactive Behavior', () => {
        let trigger;
        let menu;
        let controller;

        beforeEach(() => {
            document.body.innerHTML = `
                <div class="create-match-dropdown">
                    <button id="createMatchDropdownButton" type="button" aria-haspopup="menu" aria-expanded="false" aria-controls="createMatchMenu">
                        Import
                        <i id="createMatchChevron"></i>
                    </button>
                    <div id="createMatchMenu" class="hidden" role="menu">
                        <button id="importXmlButton" type="button" role="menuitem">Import Match File</button>
                        <button id="reportFromXmlButton" type="button" role="menuitem">Match Report from File</button>
                    </div>
                </div>
            `;
            trigger = document.getElementById('createMatchDropdownButton');
            menu = document.getElementById('createMatchMenu');
            controller = initCreateMatchDropdown(document);
        });

        afterEach(() => {
            controller?.destroy();
            document.body.innerHTML = '';
        });

        test('toggles menu visibility and aria-expanded on trigger click', () => {
            expect(menu.classList.contains('hidden')).toBe(true);
            expect(trigger.getAttribute('aria-expanded')).toBe('false');

            trigger.click();
            expect(menu.classList.contains('hidden')).toBe(false);
            expect(trigger.getAttribute('aria-expanded')).toBe('true');

            trigger.click();
            expect(menu.classList.contains('hidden')).toBe(true);
            expect(trigger.getAttribute('aria-expanded')).toBe('false');
        });

        test('closes when clicking outside the dropdown', () => {
            trigger.click();
            expect(menu.classList.contains('hidden')).toBe(false);

            document.body.click();
            expect(menu.classList.contains('hidden')).toBe(true);
            expect(trigger.getAttribute('aria-expanded')).toBe('false');
        });

        test('closes on Escape key and refocuses trigger', () => {
            trigger.click();
            expect(menu.classList.contains('hidden')).toBe(false);

            const event = new KeyboardEvent('keydown', { key: 'Escape' });
            document.dispatchEvent(event);

            expect(menu.classList.contains('hidden')).toBe(true);
            expect(trigger.getAttribute('aria-expanded')).toBe('false');
            expect(document.activeElement).toBe(trigger);
        });

        test('closes when a menu item is clicked', () => {
            trigger.click();
            expect(menu.classList.contains('hidden')).toBe(false);

            const importItem = document.getElementById('importXmlButton');
            importItem.click();

            expect(menu.classList.contains('hidden')).toBe(true);
            expect(trigger.getAttribute('aria-expanded')).toBe('false');
        });
    });
});
