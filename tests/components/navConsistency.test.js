import fs from 'fs';
import path from 'path';

describe('Navigation Menu Consistency Across Screens', () => {
    const htmlFiles = [
        {
            file: 'src/index.html',
            matchesHref: '#saved-games',
            configHref: '#configure',
            helpHref: '#help',
            sequenceHref: 'spike/sequences/',
            sequenceCurrent: false
        },
        {
            file: 'src/timeline-video.html',
            matchesHref: 'index.html#saved-games',
            configHref: 'index.html#configure',
            helpHref: 'index.html#help',
            sequenceHref: 'spike/sequences/',
            sequenceCurrent: false
        },
        {
            file: 'src/spike/sequences/index.html',
            matchesHref: '../../index.html#saved-games',
            configHref: '../../index.html#configure',
            helpHref: '../../index.html#help',
            sequenceHref: './',
            sequenceCurrent: true
        }
    ];

    htmlFiles.forEach(({ file, matchesHref, configHref, helpHref, sequenceHref, sequenceCurrent }) => {
        describe(`in ${file}`, () => {
            let container;

            beforeEach(() => {
                const filePath = path.resolve(process.cwd(), file);
                const html = fs.readFileSync(filePath, 'utf8');
                const parser = new DOMParser();
                const doc = parser.parseFromString(html, 'text/html');
                container = doc;
            });

            test('main menu lists Configure and Sequence trial on the left, Help on the right, and GitHub in the footer', () => {
                const navLinks = Array.from(container.querySelectorAll('#mainMenu .nav-link'));
                expect(navLinks).toHaveLength(3);

                const linkTexts = navLinks.map(el => el.querySelector('span')?.textContent.trim() || el.textContent.trim());
                expect(linkTexts).toEqual(['Configure', 'Sequence trial', 'Help']);

                expect(navLinks[0].getAttribute('href')).toBe(configHref);
                expect(navLinks[1].id).toBe('navSequences');
                expect(navLinks[1].getAttribute('href')).toBe(sequenceHref);
                expect(navLinks[1].querySelector('.fa-flask')).not.toBeNull();
                expect(navLinks[1].classList.contains('nav-link-active')).toBe(sequenceCurrent);
                expect(navLinks[1].getAttribute('aria-current')).toBe(sequenceCurrent ? 'page' : null);
                expect(navLinks[2].id).toBe('navHelp');
                expect(navLinks[2].getAttribute('href')).toBe(helpHref);

                expect(container.querySelector('#mainMenu a[href*="github.com"]')).toBeNull();
                const footerGithub = container.querySelector('.app-footer a[href*="github.com"]');
                expect(footerGithub).not.toBeNull();
                expect(footerGithub.getAttribute('rel')).toContain('noopener');
            });

            test('does not contain "Event Capture", "Saved Games", or redundant "Matches" link in main menu', () => {
                const navLinks = Array.from(container.querySelectorAll('#mainMenu .nav-link'));
                const linkTexts = navLinks.map(el => el.textContent);
                expect(linkTexts.some(t => t.includes('Event Capture'))).toBe(false);
                expect(linkTexts.some(t => t.includes('Saved Games'))).toBe(false);
                expect(linkTexts.some(t => t.includes('Matches'))).toBe(false);
            });

            test('mobile and desktop brand logos link to saved matches', () => {
                const brands = Array.from(container.querySelectorAll('.app-brand'));
                expect(brands.length).toBeGreaterThanOrEqual(2);

                brands.forEach(brand => {
                    expect(brand.tagName.toLowerCase()).toBe('a');
                    expect(brand.getAttribute('href')).toBe(matchesHref);
                    expect(brand.textContent).toContain('Matchlib - Coding');
                    expect(brand.textContent).not.toContain('Hockey Tracker');
                    expect(brand.querySelector('.fa-hockey-puck')).toBeNull();
                    expect(brand.querySelector('img.app-brand-icon')).not.toBeNull();
                });
            });
        });
    });

    test('Matches header is simplified and Saved Matches groups Search, Import, and Cloud Sync above the list', () => {
        const html = fs.readFileSync(path.resolve(process.cwd(), 'src/index.html'), 'utf8');
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const header = doc.querySelector('#saved-games-view .page-header');
        expect(header).not.toBeNull();
        expect(header.querySelector('.page-subtitle')).toBeNull();
        expect(header.querySelector('#cloudSyncButton')).toBeNull();
        expect(header.querySelector('#createMatchDropdownButton')).toBeNull();

        const libraryToolbar = doc.querySelector('#saved-games-view .saved-matches-toolbar');
        expect(libraryToolbar).not.toBeNull();
        expect(libraryToolbar.querySelector('#savedGamesSearchInput')).not.toBeNull();
        expect(libraryToolbar.querySelector('#cloudSyncButton')).not.toBeNull();
        expect(libraryToolbar.querySelector('#createMatchDropdownButton')).not.toBeNull();
        expect(header.querySelector('a[href="spike/sequences/"]')).toBeNull();
    });

    test('Match Review event filter dropdown is left-anchored so checkboxes and labels do not clip off-screen', () => {
        const html = fs.readFileSync(path.resolve(process.cwd(), 'src/timeline-video.html'), 'utf8');
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const panel = doc.querySelector('#filter-dropdown-panel');
        expect(panel).not.toBeNull();
        expect(panel.classList.contains('left-0')).toBe(true);
        expect(panel.classList.contains('right-0')).toBe(false);
    });
});
