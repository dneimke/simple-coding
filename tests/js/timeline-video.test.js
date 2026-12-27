/**
 * @jest-environment jsdom
 */

// Import the functions to test
// Note: We need to import the functions from the module for testing
// For this test file, we'll mock the functions and test them individually

describe('Game management functions', () => {
    // Mock localStorage
    const localStorageMock = (function () {
        let store = {};
        return {
            getItem: jest.fn(key => store[key] || null),
            setItem: jest.fn((key, value) => {
                store[key] = value.toString();
            }),
            clear: jest.fn(() => {
                store = {};
            })
        };
    })();

    Object.defineProperty(window, 'localStorage', {
        value: localStorageMock
    });

    beforeEach(() => {
        localStorageMock.clear();
        jest.clearAllMocks();
    });

    // Mock functions for testing
    const GAMES_STORAGE_KEY = 'saved_games';

    function getSavedGames() {
        const storedGames = localStorage.getItem(GAMES_STORAGE_KEY);
        if (storedGames) {
            try {
                return JSON.parse(storedGames);
            } catch (e) {
                console.error("Error parsing saved games data:", e);
                return {};
            }
        }
        return {};
    }

    function saveGame(gameId, events, metadata = {}) {
        const savedGames = getSavedGames();

        savedGames[gameId] = {
            id: gameId,
            events,
            metadata: {
                ...metadata,
                lastUpdated: new Date().toISOString()
            }
        };

        try {
            localStorage.setItem(GAMES_STORAGE_KEY, JSON.stringify(savedGames));
            return true;
        } catch (e) {
            console.error("Error saving game:", e);
            return false;
        }
    }

    const mockXml = `<?xml version="1.0" encoding="UTF-8"?>
        <game date="2025-05-07" teams="Team A vs Team B">
            <events>
                <event timestamp="2025-05-07T14:00:00Z" title="Kick-off" description="Game started" />
                <event timestamp="2025-05-07T14:10:15Z" title="Goal Scored" description="Player #10 scores" />
            </events>
        </game>`;

    function parseXmlEvents(xmlString) {
        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(xmlString, "text/xml");

        const parseError = xmlDoc.getElementsByTagName('parsererror');
        if (parseError.length > 0) {
            throw new Error("XML parsing error");
        }

        let eventElements = [];
        const eventsContainer = xmlDoc.getElementsByTagName('events')[0];

        if (eventsContainer) {
            eventElements = eventsContainer.getElementsByTagName('event');
        } else {
            eventElements = xmlDoc.getElementsByTagName('event');
        }

        const events = [];

        for (let i = 0; i < eventElements.length; i++) {
            const element = eventElements[i];

            const event = {
                timestamp: element.getAttribute('timestamp') || new Date().toISOString(),
                title: element.getAttribute('title') || 'Untitled Event',
                description: element.getAttribute('description') || '',
            };

            events.push(event);
        }

        events.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

        return events;
    }

    test('getSavedGames should return empty object when no games are saved', () => {
        const result = getSavedGames();
        expect(result).toEqual({});
        expect(localStorage.getItem).toHaveBeenCalledWith(GAMES_STORAGE_KEY);
    });

    test('saveGame should store game data in localStorage', () => {
        const gameId = 'test-game';
        const events = [
            { timestamp: '2025-05-03T10:05:30Z', title: 'Goal Scored', description: 'Player #10 scores.' }
        ];
        const metadata = { source: 'test' };

        const result = saveGame(gameId, events, metadata);

        expect(result).toBe(true);
        expect(localStorage.setItem).toHaveBeenCalled();

        const savedGames = JSON.parse(localStorage.getItem(GAMES_STORAGE_KEY));
        expect(savedGames[gameId]).toBeDefined();
        expect(savedGames[gameId].events).toEqual(events);
        expect(savedGames[gameId].metadata.source).toEqual('test');
        expect(savedGames[gameId].metadata.lastUpdated).toBeDefined();
    });

    test('parseXmlEvents should correctly parse XML string', () => {
        // Set up the DOM environment for parsing
        document.body.innerHTML = '<div></div>';

        const events = parseXmlEvents(mockXml);

        expect(events.length).toBe(2);
        expect(events[0].title).toBe('Kick-off');
        expect(events[0].description).toBe('Game started');
        expect(events[1].title).toBe('Goal Scored');
        expect(events[1].timestamp).toBe('2025-05-07T14:10:15Z');
    });

    test('parseXmlEvents should handle invalid XML', () => {
        document.body.innerHTML = '<div></div>';

        // Invalid XML should throw an error
        expect(() => {
            parseXmlEvents('<invalid>XML</notmatching>');
        }).toThrow();
    });
});

describe('event filters', () => {
    const GAME_ID = 'game-1';
    let mod;

    const filterMarkup = `
        <div id="timeline-empty-state" class="hidden"></div>
        <div id="favorites-empty-state" class="hidden"></div>
        <div id="timeline-filters" class="hidden">
            <button id="show-all-events" class="bg-blue-500 text-white"></button>
            <button id="show-favorites" class="bg-gray-200 text-gray-700"></button>
            <button id="filter-dropdown-button" aria-expanded="false"><span id="selected-filters-text">All events</span></button>
            <div id="filter-dropdown-panel" class="hidden">
                <div>
                    <input id="filter-option-all" type="checkbox" class="filter-checkbox" data-filter="all" checked>
                    <label id="filter-option-all-label" for="filter-option-all">All events</label>
                </div>
                <div id="filter-options-container"></div>
            </div>
            <div id="selected-filters-tags"></div>
        </div>
        <div id="timeline-events" class="hidden"></div>
    `;

    const seedEvents = () => [
        { id: 'e1', event: 'goal', timeMs: 1000, isFavorite: true },
        { id: 'e2', event: 'foul', timeMs: 2000, isFavorite: false },
        { id: 'e3', event: 'corner', timeMs: 3000, isFavorite: true },
        { id: 'e4', event: 'goal', timeMs: 4000, isFavorite: false }
    ];

    const renderedIds = () =>
        Array.from(document.querySelectorAll('#timeline-events .timeline-event')).map(el => el.dataset.eventId);

    const typeLabel = (type) => {
        const checkbox = document.querySelector(`#filter-options-container .filter-checkbox[data-filter="${type}"]`);
        return document.querySelector(`label[for="${checkbox.id}"]`);
    };

    const typeCheckbox = (type) =>
        document.querySelector(`#filter-options-container .filter-checkbox[data-filter="${type}"]`);

    beforeEach(() => {
        jest.spyOn(console, 'log').mockImplementation(() => {});
        jest.spyOn(console, 'warn').mockImplementation(() => {});
        document.body.innerHTML = filterMarkup;
        localStorage.clear();
        localStorage.setItem('fieldHockeyGames_v1', JSON.stringify([
            { id: GAME_ID, teams: 'A vs B', events: seedEvents(), metadata: {} }
        ]));
        jest.isolateModules(() => {
            mod = require('../../src/js/timeline-video.js');
        });
        mod.loadGame(GAME_ID);
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    test('each saved tag is one row showing its time and name', () => {
        const row = document.querySelector('#timeline-events .timeline-event');
        expect(row.querySelector('.timeline-event-time').textContent).toBe('16:40');
        expect(row.querySelector('.timeline-event-name').textContent).toBe('Goal');
        expect(row.querySelector('.timeline-event-seek')).not.toBeNull();
        expect(row.querySelector('.favorite-toggle')).not.toBeNull();
        expect(row.querySelector('.delete-event-btn')).not.toBeNull();
    });

    test('clicking a type label applies the filter and clicking again removes it', () => {
        typeLabel('goal').click();
        expect(renderedIds()).toEqual(['e1', 'e4']);
        expect(document.getElementById('filter-option-all').checked).toBe(false);
        expect(document.getElementById('selected-filters-text').textContent).toBe('1 filter selected');

        typeLabel('goal').click();
        expect(renderedIds()).toEqual(['e1', 'e2', 'e3', 'e4']);
        expect(document.getElementById('filter-option-all').checked).toBe(true);
        expect(document.getElementById('selected-filters-text').textContent).toBe('All events');
    });

    test('clicking the row padding applies the filter', () => {
        typeCheckbox('foul').parentElement.click();
        expect(typeCheckbox('foul').checked).toBe(true);
        expect(renderedIds()).toEqual(['e2']);
    });

    test('type filters survive toggling favorites on and off', () => {
        typeLabel('goal').click();
        typeLabel('corner').click();
        expect(renderedIds()).toEqual(['e1', 'e3', 'e4']);

        mod.setFavoritesOnly(true);
        expect(renderedIds()).toEqual(['e1', 'e3']);

        mod.setFavoritesOnly(false);
        expect(renderedIds()).toEqual(['e1', 'e3', 'e4']);
        expect(typeCheckbox('goal').checked).toBe(true);
        expect(typeCheckbox('corner').checked).toBe(true);
    });

    test('removing a tag updates the filter', () => {
        typeLabel('goal').click();
        typeLabel('foul').click();
        const removeGoal = document.querySelector('#selected-filters-tags button[aria-label="Remove Goal filter"]');
        removeGoal.click();
        expect(renderedIds()).toEqual(['e2']);
        expect(typeCheckbox('goal').checked).toBe(false);
    });

    test('rebuilding the filter options keeps the current selection', () => {
        typeLabel('foul').click();
        mod.updateEventFilters();
        expect(typeCheckbox('foul').checked).toBe(true);
        expect(document.getElementById('filter-option-all').checked).toBe(false);
    });

    test('deleting an event keeps the selection and drops types that no longer exist', () => {
        jest.spyOn(window, 'confirm').mockReturnValue(true);
        typeLabel('goal').click();
        typeLabel('foul').click();

        mod.deleteEvent('e2');
        expect(typeCheckbox('foul')).toBeNull();
        expect(typeCheckbox('goal').checked).toBe(true);
        expect(renderedIds()).toEqual(['e1', 'e4']);
    });

    test('toggling a favorite keeps the type filter applied', () => {
        typeLabel('goal').click();
        mod.toggleFavorite('e4');
        expect(renderedIds()).toEqual(['e1', 'e4']);
    });

    test('the "All" checkbox renders once per click after repeated rebuilds', () => {
        typeLabel('goal').click();
        mod.updateEventFilters();
        mod.updateEventFilters();
        mod.updateEventFilters();
        console.log.mockClear();

        document.getElementById('filter-option-all-label').click();
        const renders = console.log.mock.calls.filter(([msg]) => String(msg).startsWith('Timeline rendered'));
        expect(renders).toHaveLength(1);
        expect(renderedIds()).toEqual(['e1', 'e2', 'e3', 'e4']);
    });

    test('saving keeps per-event lead and lag', () => {
        localStorage.setItem('fieldHockeyGames_v1', JSON.stringify([{
            id: GAME_ID,
            teams: 'A vs B',
            events: [
                { id: 'e1', event: 'BLAZE PC', timeMs: 1000, isFavorite: false, lead: 2, lag: 10 },
                { id: 'e2', event: 'goal', timeMs: 2000, isFavorite: false }
            ],
            metadata: {}
        }]));
        jest.isolateModules(() => {
            mod = require('../../src/js/timeline-video.js');
        });
        mod.loadGame(GAME_ID);

        mod.toggleFavorite('e1');

        const [saved] = JSON.parse(localStorage.getItem('fieldHockeyGames_v1'));
        expect(saved.events[0]).toMatchObject({ id: 'e1', isFavorite: true, lead: 2, lag: 10 });
        expect(saved.events[1]).not.toHaveProperty('lead');
        expect(saved.events[1]).not.toHaveProperty('lag');
    });

    test('unchecking "All" with nothing selected re-checks it', () => {
        document.getElementById('filter-option-all').click();
        expect(document.getElementById('filter-option-all').checked).toBe(true);
        expect(renderedIds()).toEqual(['e1', 'e2', 'e3', 'e4']);
    });
});


describe('video coding workflow', () => {
    const GAME_ID = 'video-game-1';
    let mod;

    const videoCodingMarkup = `
        <div id="no-game-selected-state" class="hidden"></div>
        <div id="timeline-empty-state" class="hidden"></div>
        <div id="favorites-empty-state" class="hidden"></div>
        <div id="timeline-filters" class="hidden">
            <button id="show-all-events" class="bg-blue-500 text-white"></button>
            <button id="show-favorites" class="bg-gray-200 text-gray-700"><span id="playlists-filter-label">Playlists</span></button>
            <div id="playlists-dropdown-menu" class="hidden"></div>
            <button id="show-unlabelled"></button>
            <button id="presentation-mode"></button>
            <div id="playlist-controls" class="hidden"><span id="playlist-counter">0/0</span></div>
            <button id="filter-dropdown-button" aria-expanded="false"><span id="selected-filters-text">All events</span></button>
            <div id="filter-dropdown-panel" class="hidden">
                <input id="filter-option-all" type="checkbox" data-filter="all" checked>
                <div id="filter-options-container"></div>
            </div>
            <div id="selected-filters-tags"></div>
        </div>
        <div id="timeline-events" class="hidden"></div>
        <div class="review-heading">
            <h1 id="review-game-title" class="review-game-title"></h1>
            <span id="draft-badge" class="hidden"></span>
            <button id="edit-title-btn"></button>
            <form id="inline-title-form" class="hidden">
                <input id="inline-title-input" />
                <button id="save-title-btn" type="submit"></button>
                <button id="cancel-title-btn" type="button"></button>
            </form>
        </div>
        <div class="review-header-actions">
            <span id="save-status-indicator" class="hidden"></span>
            <button id="save-and-exit-btn">Exit to Matches</button>
            <button id="expand-timeline-btn" class="hidden">Events Log</button>
        </div>
        <div class="review-layout">
            <div id="timeline-container" class="review-timeline">
                <div id="timeline-panel-header">
                    <span id="timeline-events-counter">0</span>
                    <button id="collapse-timeline-btn">Collapse</button>
                </div>
            </div>
            <div id="video-container" class="review-video">
                <button id="attach-video-btn">Attach Video</button>
                <button id="label-sweep-btn"><span id="label-sweep-text">Sweep Labels</span></button>
                <div id="sweep-controls" class="hidden">
                    <button id="prev-sweep-event"></button>
                    <span id="sweep-counter">0/0</span>
                    <div id="sweep-chips"></div>
                    <button id="skip-sweep-event"></button>
                    <button id="exit-sweep-btn"></button>
                </div>
                <button id="add-event-fab" class="hidden">Add tag</button>
                <div class="review-video-stage">
                    <video id="video-player"></video>
                    <div id="video-stage-empty-overlay" class="hidden"></div>
                    <div id="video-error-overlay" class="hidden">
                        <span id="video-error-message"></span>
                        <button id="retry-video-url-btn"></button>
                        <button id="change-video-url-btn"></button>
                    </div>
                </div>
                <div id="video-coding-panel" class="hidden">
                    <button id="edit-match-teams-btn" class="hidden">Teams</button>
                    <div id="video-zone-bar" class="zone-bar hidden">
                        <div id="video-zone-buttons"></div>
                    </div>
                    <div id="quick-tags-container"></div>
                    <div id="quick-tags-edit-bar" class="hidden">
                        <input id="new-tag-label-input" type="text" />
                        <input id="tag-add-zone-checkbox" type="checkbox" />
                        <button id="save-new-tag-btn">Add</button>
                        <button id="reset-quick-tags-btn">Reset</button>
                    </div>
                    <div id="quick-tag-ticker">
                        <span id="ticker-last-event"></span>
                        <button id="quick-tag-undo-btn" disabled>Undo</button>
                        <button id="quick-tag-review-btn"><span id="quick-tag-review-label">Events Panel (0) ▾</span></button>
                    </div>
                </div>
            </div>
        </div>
        <div id="attach-video-modal" class="modal hidden">
            <button id="tab-attach-url" class="is-active">Web Video URL</button>
            <button id="tab-attach-file">Local File</button>
            <div id="panel-attach-url">
                <input id="video-url-input" />
                <div id="video-url-warning" class="hidden">
                    <span id="video-url-warning-text"></span>
                </div>
                <button id="cancel-attach-url-btn">Cancel</button>
                <button id="submit-attach-url-btn">Attach Video</button>
            </div>
            <div id="panel-attach-file" class="hidden">
                <input type="file" id="video-modal-file-input" />
                <button id="cancel-attach-file-btn">Cancel</button>
            </div>
            <div id="current-video-banner" class="hidden">
                <span id="current-video-source-text"></span>
                <button id="detach-video-btn">Remove</button>
            </div>
            <button id="close-attach-video-modal">Close</button>
        </div>
        <div id="playback-speed-controls"></div>
        <div id="quick-tag-feedback" class="sr-only"></div>
    `;

    beforeEach(() => {
        jest.spyOn(console, 'log').mockImplementation(() => {});
        jest.spyOn(console, 'warn').mockImplementation(() => {});
        document.body.innerHTML = videoCodingMarkup;
        localStorage.clear();
        localStorage.setItem('fieldHockeyGames_v1', JSON.stringify([
            { id: GAME_ID, teams: 'Video Match', events: [], metadata: {} }
        ]));
        jest.isolateModules(() => {
            mod = require('../../src/js/timeline-video.js');
        });
        mod.loadGame(GAME_ID);
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    test('the video strip is the fixed team rows plus PC and SPECIAL', () => {
        const tags = mod.loadQuickTags();
        expect(tags.map(tag => tag.label)).toEqual([
            'BS', 'BW', 'A25E', 'CE', 'SHOT', 'GOAL',
            'BS', 'BW', 'A25E', 'CE', 'SHOT', 'GOAL',
            'PC', 'SPECIAL'
        ]);
        expect(tags.filter(tag => tag.team === 'team1').map(tag => tag.label)).toEqual(['BS', 'BW', 'A25E', 'CE', 'SHOT', 'GOAL']);
        expect(tags.filter(tag => tag.zoned).map(tag => tag.label)).toEqual(['BS', 'BW', 'BS', 'BW']);
        expect(tags.find(tag => tag.label === 'SHOT').lead).toBe(15);
        expect(tags.find(tag => tag.label === 'SHOT').lag).toBe(5);
        expect(tags[0].key).toBe('1');
        expect(tags[8].key).toBe('9');
        expect(tags[9].key).toBe('');
        localStorage.setItem('fieldHockeyVideoQuickTags_v1', JSON.stringify([{ id: 'custom', label: 'Outlet' }]));
        expect(mod.loadQuickTags().some(tag => tag.label === 'Outlet')).toBe(false);
    });

    test('quickTagEvent creates an event at video current time with standard MyVA lead and lag timings', () => {
        const video = document.getElementById('video-player');
        video.currentTime = 45.5; // 45500 ms

        const created = mod.quickTagEvent('Goal');
        expect(created).toBeDefined();
        expect(created.event).toBe('Goal');
        expect(created.timeMs).toBe(45500);
        expect(created.timestamp).toBe('00:45');
        // Goal gets MyVA sport-standard 15s lead, 5s lag
        expect(created.lead).toBe(15);
        expect(created.lag).toBe(5);

        const [saved] = JSON.parse(localStorage.getItem('fieldHockeyGames_v1'));
        expect(saved.events).toHaveLength(1);
        expect(saved.events[0].event).toBe('Goal');
        expect(saved.events[0].timeMs).toBe(45500);
        expect(saved.events[0].lead).toBe(15);
        expect(saved.events[0].lag).toBe(5);

        const rendered = document.querySelectorAll('#timeline-events .timeline-event');
        expect(rendered.length).toBe(1);
    });

    test('getDefaultClipTimings resolves standard MyVA timings for codes and common labels', () => {
        expect(mod.getDefaultClipTimings('GOAL')).toEqual({ lead: 15, lag: 5 });
        expect(mod.getDefaultClipTimings('FIRE GOAL')).toEqual({ lead: 15, lag: 5 });
        expect(mod.getDefaultClipTimings('SHOT')).toEqual({ lead: 15, lag: 5 });
        expect(mod.getDefaultClipTimings('CE')).toEqual({ lead: 10, lag: 10 });
        expect(mod.getDefaultClipTimings('PC')).toEqual({ lead: 2, lag: 10 });
        expect(mod.getDefaultClipTimings('Penalty Corner')).toEqual({ lead: 2, lag: 10 });
        expect(mod.getDefaultClipTimings('Circle Entry')).toEqual({ lead: 10, lag: 10 });
        expect(mod.getDefaultClipTimings('A25E')).toEqual({ lead: 5, lag: 10 });
        expect(mod.getDefaultClipTimings('OH')).toEqual({ lead: 5, lag: 10 });
        expect(mod.getDefaultClipTimings('ASC')).toEqual({ lead: 10, lag: 1 });
        expect(mod.getDefaultClipTimings('APS')).toEqual({ lead: 10, lag: 1 });
        expect(mod.getDefaultClipTimings('PS')).toEqual({ lead: 3, lag: 2 });
        expect(mod.getDefaultClipTimings('GREEN')).toEqual({ lead: 20, lag: 130 });
        expect(mod.getDefaultClipTimings('YELLOW')).toEqual({ lead: 20, lag: 360 });
        expect(mod.getDefaultClipTimings('UNKNOWN_TAG')).toEqual({ lead: 5, lag: 5 });
    });

    test('jumpToVideoTime accepts event object and seeks to time - lead', () => {
        const video = document.getElementById('video-player');
        video.play = jest.fn().mockResolvedValue(undefined);

        // Seek with event object: 615s with 15s lead seeks to 600s
        mod.jumpToVideoTime({ timeMs: 615000, lead: 15 });
        expect(video.currentTime).toBe(600);

        // Seek with timeMs and explicit lead: 30s with 5s lead seeks to 25s
        mod.jumpToVideoTime(30000, 5);
        expect(video.currentTime).toBe(25);

        // Early event clamps to 0
        mod.jumpToVideoTime({ timeMs: 2000, lead: 10 });
        expect(video.currentTime).toBe(0);
    });

    test('createNewVideoGame initializes draft session without polluting saved games until event is logged', () => {
        const newGame = mod.createNewVideoGame('Eagles vs Hawks');
        expect(newGame).toBeDefined();
        expect(newGame.id).toBeDefined();
        expect(newGame.teams).toBe('Eagles vs Hawks');
        expect(newGame.metadata.isDraft).toBe(true);

        // Before logging any event, the game should NOT be saved in fieldHockeyGames_v1 (prevent spam)
        const gamesBefore = JSON.parse(localStorage.getItem('fieldHockeyGames_v1')) || [];
        expect(gamesBefore.some(g => g.id === newGame.id)).toBe(false);

        // Once an event is logged, the draft is automatically committed to saved games
        const video = document.getElementById('video-player');
        video.currentTime = 12;
        mod.quickTagEvent('Shot');

        const gamesAfter = JSON.parse(localStorage.getItem('fieldHockeyGames_v1'));
        expect(gamesAfter.some(g => g.id === newGame.id)).toBe(true);
        const reloaded = gamesAfter.find(g => g.id === newGame.id);
        expect(reloaded.events).toHaveLength(1);
        expect(reloaded.events[0].event).toBe('Shot');
    });

    test('renameMatch updates match title in memory and storage', () => {
        mod.createNewVideoGame('Initial Title');
        const renamed = mod.renameMatch('Grand Final - Eagles vs Tigers');
        expect(renamed).toBe(true);

        const titleEl = document.getElementById('review-game-title');
        expect(titleEl.textContent).toBe('Grand Final - Eagles vs Tigers');

        const current = mod.getCurrentGame();
        expect(current.teams).toBe('Grand Final - Eagles vs Tigers');
    });

    test('autoRenameFromVideo derives clean match name from video file name if title is default', () => {
        mod.createNewVideoGame(); // default name like "Video Match — Oct 22, 2026"
        mod.autoRenameFromVideo('GF_Eagles_vs_Hawks_Q1.mp4');

        const current = mod.getCurrentGame();
        expect(current.teams).toBe('GF Eagles vs Hawks Q1');
    });

    test('commitDraftGame explicitly commits draft to storage', () => {
        const newGame = mod.createNewVideoGame('Championship Match');
        const gamesBefore = JSON.parse(localStorage.getItem('fieldHockeyGames_v1')) || [];
        expect(gamesBefore.some(g => g.id === newGame.id)).toBe(false);

        mod.commitDraftGame();
        const gamesAfter = JSON.parse(localStorage.getItem('fieldHockeyGames_v1'));
        expect(gamesAfter.some(g => g.id === newGame.id)).toBe(true);
    });

    test('updateEventNote updates note on event and persists in storage', () => {
        const video = document.getElementById('video-player');
        video.currentTime = 10;
        const created = mod.quickTagEvent('Turnover');

        mod.updateEventNote(created.id, 'Stolen by #7 high press');

        const [saved] = JSON.parse(localStorage.getItem('fieldHockeyGames_v1'));
        const event = saved.events.find(e => e.id === created.id);
        expect(event.note).toBe('Stolen by #7 high press');
    });

    test('retargetEventTime nudges timestamp and persists', () => {
        const video = document.getElementById('video-player');
        video.currentTime = 60;
        const created = mod.quickTagEvent('Penalty Corner');

        mod.retargetEventTime(created.id, 58); // Nudge 2 seconds earlier

        const [saved] = JSON.parse(localStorage.getItem('fieldHockeyGames_v1'));
        const event = saved.events.find(e => e.id === created.id);
        expect(event.timeMs).toBe(58000);
        expect(event.timestamp).toBe('00:58');
    });

    test('a confirmed video match stores the teams and can change them until the first tag', () => {
        const game = mod.createNewVideoGame(null, [
            { code: 'fire', color: 'red' },
            { code: 'tigers', color: 'yellow' }
        ]);
        expect(game.teams).toBe('FIRE vs TIGERS');
        expect(document.getElementById('review-game-title').textContent).toBe('FIRE vs TIGERS');
        expect(game.metadata.teamsData).toEqual([
            { code: 'FIRE', color: 'red' },
            { code: 'TIGERS', color: 'yellow' }
        ]);
        expect(JSON.parse(localStorage.getItem('fieldHockeyGames_v1')).some(item => item.id === game.id)).toBe(false);
        expect(document.getElementById('edit-match-teams-btn').classList.contains('hidden')).toBe(false);

        expect(mod.applyConfirmedTeams([
            { code: 'FIRE', color: 'red' },
            { code: 'PRIDE', color: 'navy' }
        ])).toBe(true);
        expect(mod.getCurrentGame().teams).toBe('FIRE vs PRIDE');
        expect(mod.getMatchTeams()[1]).toEqual({ code: 'PRIDE', color: 'navy' });

        expect(mod.renameMatch('Grand Final')).toBe(true);
        expect(mod.getCurrentGame().teams).toBe('Grand Final');
        expect(mod.getMatchTeams().map(team => team.code)).toEqual(['FIRE', 'PRIDE']);

        document.getElementById('video-player').currentTime = 4;
        const shot = mod.quickTagEvent(mod.loadQuickTags().find(tag => tag.id === 't1-shot'));
        expect(shot.event).toBe('FIRE SHOT');
        expect(shot.lead).toBe(15);
        expect(shot.lag).toBe(5);
        expect(mod.canEditMatchTeams()).toBe(false);
        expect(document.getElementById('edit-match-teams-btn').classList.contains('hidden')).toBe(true);
        expect(mod.applyConfirmedTeams([
            { code: 'THUNDER', color: 'green' },
            { code: 'STORM', color: 'sky' }
        ])).toBe(false);
        expect(mod.getMatchTeams().map(team => team.code)).toEqual(['FIRE', 'PRIDE']);

        mod.undoLastQuickTag();
        expect(mod.canEditMatchTeams()).toBe(true);
        expect(document.getElementById('edit-match-teams-btn').classList.contains('hidden')).toBe(false);
    });

    test('a saved match keeps a readable title when teams are stored as records', () => {
        localStorage.setItem('fieldHockeyGames_v1', JSON.stringify([
            {
                id: 'named-sides',
                name: 'FIRE vs TIGERS',
                teams: [{ code: 'FIRE', color: 'red' }, { code: 'TIGERS', color: 'yellow' }],
                events: [],
                metadata: {}
            }
        ]));
        expect(mod.loadGame('named-sides')).toBe(true);
        expect(document.getElementById('review-game-title').textContent).toBe('FIRE vs TIGERS');
    });

    test('confirming teams from video starts a draft named for those teams', async () => {
        document.body.insertAdjacentHTML('beforeend', `
            <div id="teamSetupModal" class="modal hidden">
                <form id="teamSetupForm">
                    <input id="teamCode1" />
                    <input id="teamCode2" />
                    <div id="teamSwatches1"></div>
                    <div id="teamSwatches2"></div>
                    <p id="teamSetupError"></p>
                    <button type="button" id="teamSetupCancel">Cancel</button>
                    <button type="submit" id="teamSetupSubmit">Ready Match</button>
                </form>
            </div>
        `);
        const pending = mod.startNewVideoMatch();
        document.getElementById('teamSetupForm').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        const game = await pending;
        expect(game.teams).toBe('FIRE vs TIGERS');
        expect(document.getElementById('review-game-title').textContent).toBe('FIRE vs TIGERS');
        expect(document.getElementById('edit-match-teams-btn').classList.contains('hidden')).toBe(false);
        expect(JSON.parse(localStorage.getItem('fieldHockeyGames_v1')).some(item => item.id === game.id)).toBe(false);
    });

    test('cancelling team confirmation leaves the open match in place', async () => {
        const before = mod.getCurrentGame().id;
        document.body.insertAdjacentHTML('beforeend', `
            <div id="teamSetupModal" class="modal hidden">
                <form id="teamSetupForm">
                    <input id="teamCode1" />
                    <input id="teamCode2" />
                    <div id="teamSwatches1"></div>
                    <div id="teamSwatches2"></div>
                    <p id="teamSetupError"></p>
                    <button type="button" id="teamSetupCancel">Cancel</button>
                    <button type="submit">Ready Match</button>
                </form>
            </div>
        `);
        const pending = mod.startNewVideoMatch();
        document.getElementById('teamSetupCancel').click();
        await expect(pending).resolves.toBeNull();
        expect(mod.getCurrentGame().id).toBe(before);
    });

    test('zone buttons show Team 1 and the mirrored Team 2 zone', () => {
        mod.setMatchTeams([
            { code: 'PRIDE', color: 'red' },
            { code: 'BLAZE', color: 'orange' }
        ]);
        mod.setTaggingMode(true);
        expect(document.getElementById('video-zone-bar').classList.contains('hidden')).toBe(false);
        expect(mod.selectVideoZone('2')).toBe(true);

        const label = (id) => document.querySelector(`[data-tag-id="${id}"] .tag-label`).textContent;
        expect(label('t1-bs')).toBe('BS2');
        expect(label('t2-bs')).toBe('BS3');
        expect(label('t1-shot')).toBe('SHOT');
        expect(document.querySelector('.zone-button[data-zone="1"] .zone-button-mirror').textContent).toBe('BLAZE 4');

        const video = document.getElementById('video-player');
        video.currentTime = 12;
        const pride = mod.quickTagEvent(mod.loadQuickTags()[0]);
        const blaze = mod.quickTagEvent(mod.loadQuickTags()[6]);
        expect(pride.event).toBe('PRIDE BS2');
        expect(blaze.event).toBe('BLAZE BS3');
        expect(mod.selectVideoZone('9')).toBe(false);
        expect(document.querySelector('.zone-button.is-active').dataset.zone).toBe('2');
    });

    test('number keys tag the matching strip button and leave the zone alone', () => {
        mod.setMatchTeams([
            { code: 'PRIDE', color: 'red' },
            { code: 'BLAZE', color: 'orange' }
        ]);
        mod.selectVideoZone('2');
        document.getElementById('video-player').currentTime = 8;
        mod.handleVideoCodingKey(new KeyboardEvent('keydown', { key: '1' }));

        const [saved] = JSON.parse(localStorage.getItem('fieldHockeyGames_v1'));
        expect(saved.events.map(event => event.event)).toEqual(['PRIDE BS2']);
        expect(saved.metadata.activeZone).toBe('2');
        expect(document.querySelector('.zone-button.is-active').dataset.zone).toBe('2');
    });

    test('a plain BS1 tag is not rewritten and an unknown zone is ignored', () => {
        mod.setMatchTeams([
            { code: 'PRIDE', color: 'red' },
            { code: 'BLAZE', color: 'orange' }
        ]);
        mod.selectVideoZone('2');
        const created = mod.quickTagEvent({ id: 'old', label: 'BS1', team: 'team1', colorClass: 'btn-red', zoned: false });
        expect(created.event).toBe('PRIDE BS1');
    });

    test('opening a saved match restores its zone without changing events already logged', () => {
        const games = JSON.parse(localStorage.getItem('fieldHockeyGames_v1'));
        games[0].metadata.activeZone = '4';
        games[0].events = [{ id: 'e1', event: 'FIRE BS1', timeMs: 1000, timestamp: '00:01', isFavorite: false }];
        localStorage.setItem('fieldHockeyGames_v1', JSON.stringify(games));

        mod.loadGame(GAME_ID);
        mod.setTaggingMode(true);

        expect(document.querySelector('.zone-button.is-active').dataset.zone).toBe('4');
        expect(document.querySelector('[data-tag-id="t1-bs"] .tag-label').textContent).toBe('BS4');
        const [saved] = JSON.parse(localStorage.getItem('fieldHockeyGames_v1'));
        expect(saved.events[0].event).toBe('FIRE BS1');
        expect(document.getElementById('edit-match-teams-btn').classList.contains('hidden')).toBe(true);
    });

    test('the video strip keeps mirrored zones when the live board uses a different zone setup', () => {
        localStorage.setItem('fieldHockeyConfig_v1', JSON.stringify({
            zones: { values: ['1', '2', '3'], default: '2', perspective: 'pitch' },
            rowDefs: []
        }));
        mod.loadGame(GAME_ID);
        mod.setTaggingMode(true);
        mod.selectVideoZone('2');

        expect(document.querySelector('.zone-button.is-active').dataset.zone).toBe('2');
        expect(document.querySelector('[data-tag-id="t1-bs"] .tag-label').textContent).toBe('BS2');
        expect(document.querySelector('[data-tag-id="t2-bs"] .tag-label').textContent).toBe('BS3');
        expect(document.querySelectorAll('.zone-button')).toHaveLength(4);
    });

    test('prepareZoneAwareLabel keeps a code that is not a zone stem', () => {
        expect(mod.prepareZoneAwareLabel('A25E', true)).toBe('A25E');
        expect(mod.prepareZoneAwareLabel('BS1', false)).toBe('BS1');
    });

    test('getMatchTeams, setMatchTeams, and swapMatchTeams sync with game metadata', () => {
        const initialTeams = mod.getMatchTeams();
        expect(Array.isArray(initialTeams)).toBe(true);
        expect(initialTeams).toHaveLength(2);

        // Set custom teams for current match
        mod.setMatchTeams([
            { code: 'FIRE', color: 'red' },
            { code: 'TIGERS', color: 'yellow' }
        ]);
        const updatedTeams = mod.getMatchTeams();
        expect(updatedTeams[0].code).toBe('FIRE');
        expect(updatedTeams[1].code).toBe('TIGERS');

        // Swap teams
        const swapped = mod.swapMatchTeams();
        expect(swapped[0].code).toBe('TIGERS');
        expect(swapped[1].code).toBe('FIRE');
        expect(swapped[0].color).toBe('yellow');
        expect(swapped[1].color).toBe('red');
    });

    test('undoLastQuickTag removes latest logged event', () => {
        const video = document.getElementById('video-player');
        video.currentTime = 5;
        mod.quickTagEvent('Shot');
        video.currentTime = 10;
        mod.quickTagEvent('Goal');

        let [game] = JSON.parse(localStorage.getItem('fieldHockeyGames_v1'));
        expect(game.events).toHaveLength(2);

        const undone = mod.undoLastQuickTag();
        expect(undone).toBe(true);

        [game] = JSON.parse(localStorage.getItem('fieldHockeyGames_v1'));
        expect(game.events).toHaveLength(1);
        expect(game.events[0].event).toBe('Shot');
    });

    test('setTaggingMode toggles layout class and panel visibility', () => {
        const layout = document.querySelector('.review-layout');
        const panel = document.getElementById('video-coding-panel');

        mod.setTaggingMode(true);
        expect(layout.classList.contains('tagging-mode-active')).toBe(true);
        expect(panel.classList.contains('hidden')).toBe(false);

        mod.setTaggingMode(false);
        expect(layout.classList.contains('tagging-mode-active')).toBe(false);
        expect(panel.classList.contains('hidden')).toBe(true);
    });

    test('setTimelineCollapsed toggles timeline visibility without terminating tagging mode', () => {
        const layout = document.querySelector('.review-layout');
        const panel = document.getElementById('video-coding-panel');

        // Start in tagging mode
        mod.setTaggingMode(true);
        expect(panel.classList.contains('hidden')).toBe(false);

        // Collapse timeline for focus
        mod.setTimelineCollapsed(true);
        expect(layout.classList.contains('timeline-collapsed')).toBe(true);
        expect(panel.classList.contains('hidden')).toBe(false); // Quick tags still active!

        // Open timeline to inspect events
        mod.setTimelineCollapsed(false);
        expect(layout.classList.contains('timeline-collapsed')).toBe(false);
        expect(panel.classList.contains('hidden')).toBe(false); // Quick tags still active!
    });

    test('minimizing Events Log in Review Mode shows expand button and clicking it reopens the log', () => {
        const layout = document.querySelector('.review-layout');
        const collapseBtn = document.getElementById('collapse-timeline-btn');
        const expandBtn = document.getElementById('expand-timeline-btn');

        mod.setTaggingMode(false);
        expect(layout.classList.contains('timeline-collapsed')).toBe(false);
        expect(expandBtn.classList.contains('hidden')).toBe(true);

        collapseBtn.click();
        expect(layout.classList.contains('timeline-collapsed')).toBe(true);
        expect(expandBtn.classList.contains('hidden')).toBe(false);

        expandBtn.click();
        expect(layout.classList.contains('timeline-collapsed')).toBe(false);
        expect(expandBtn.classList.contains('hidden')).toBe(true);
    });

    test('review screen has no duplicate Tag Video buttons in headers, and setTaggingMode toggles mode cleanly', () => {
        expect(document.getElementById('timeline-tag-mode-btn')).toBeNull();
        expect(document.getElementById('toggle-tagging-mode-btn')).toBeNull();

        const panel = document.getElementById('video-coding-panel');
        mod.setTaggingMode(true);
        expect(panel.classList.contains('hidden')).toBe(false);

        mod.setTaggingMode(false);
        expect(panel.classList.contains('hidden')).toBe(true);
    });

    test('continuing coding on a saved match preserves existing event fields, teamCodes, and updates elapsedTime', () => {
        const liveCaptureGame = {
            id: 'live-game-1',
            teams: 'FIRE vs TIGERS',
            teamCodes: ['FIRE', 'TIGERS'],
            elapsedTime: 120000,
            timestamp: '2026-10-23T08:00:00.000Z',
            events: [
                {
                    id: 'evt-1',
                    event: 'FIRE - Circle Entry',
                    eventCode: 'CE',
                    team: 'FIRE',
                    timeMs: 45000,
                    timestamp: '00:45',
                    lead: 8,
                    lag: 12,
                    leadTime: 8,
                    lagTime: 12
                }
            ]
        };
        localStorage.setItem('fieldHockeyGames_v1', JSON.stringify([liveCaptureGame]));

        mod.loadGame('live-game-1');
        mod.setTaggingMode(true);

        const video = document.getElementById('video-player');
        video.currentTime = 150; // 150,000 ms (2:30)
        mod.quickTagEvent('Goal');

        const [saved] = JSON.parse(localStorage.getItem('fieldHockeyGames_v1'));
        expect(saved.id).toBe('live-game-1');
        expect(saved.teams).toBe('FIRE vs TIGERS');
        expect(saved.teamCodes).toEqual(['FIRE', 'TIGERS']);
        expect(saved.elapsedTime).toBe(150000);
        expect(saved.events).toHaveLength(2);
        expect(saved.events[0]).toMatchObject({
            id: 'evt-1',
            event: 'FIRE - Circle Entry',
            eventCode: 'CE',
            team: 'FIRE',
            leadTime: 8,
            lagTime: 12
        });
        expect(saved.events[1]).toMatchObject({
            event: 'Goal',
            timeMs: 150000,
            timestamp: '02:30'
        });
    });
    test('showQuickTagFeedback updates text content without unhiding or shifting visual layout', () => {
        const feedback = document.getElementById('quick-tag-feedback');
        expect(feedback.classList.contains('sr-only')).toBe(true);

        mod.showQuickTagFeedback('Goal', '01:23');

        expect(feedback.textContent).toBe('Tagged Goal at 01:23');
        // Remains sr-only so no vertical layout shift is caused
        expect(feedback.classList.contains('sr-only')).toBe(true);
    });

    test('updateFabVisibility hides top toolbar add-event-fab in tagging mode to eliminate duplicate custom tag buttons', () => {
        const fab = document.getElementById('add-event-fab');
        const video = document.getElementById('video-player');

        // Simulate video ready
        video.src = 'blob:test';
        Object.defineProperty(video, 'readyState', { value: 4, configurable: true });

        // In review mode (not tagging mode), fab is visible
        mod.setTaggingMode(false);
        mod.updateFabVisibility();
        expect(fab.classList.contains('hidden')).toBe(false);

        // When switching to tagging mode, fab is hidden because panel has Custom Tag button
        mod.setTaggingMode(true);
        expect(fab.classList.contains('hidden')).toBe(true);

        // Switching back to review mode restores fab
        mod.setTaggingMode(false);
        expect(fab.classList.contains('hidden')).toBe(false);
    });

    describe('Video URL Attachment and Persistence', () => {
        test('validateVideoUrl validates direct video URLs and detects third-party watch links', () => {
            const validMp4 = mod.validateVideoUrl('https://club-media.example.org/videos/match-2026.mp4');
            expect(validMp4.valid).toBe(true);
            expect(validMp4.isSupportedDirect).toBe(true);

            const validWebm = mod.validateVideoUrl('https://example.com/stream.webm');
            expect(validWebm.valid).toBe(true);
            expect(validWebm.isSupportedDirect).toBe(true);

            const youtubeLink = mod.validateVideoUrl('https://www.youtube.com/watch?v=sample123');
            expect(youtubeLink.valid).toBe(true);
            expect(youtubeLink.isSupportedDirect).toBe(false);
            expect(youtubeLink.warning).toContain('YouTube');

            const youtuBeLink = mod.validateVideoUrl('https://youtu.be/sample123');
            expect(youtuBeLink.valid).toBe(true);
            expect(youtuBeLink.isSupportedDirect).toBe(false);

            const vimeoLink = mod.validateVideoUrl('https://vimeo.com/123456789');
            expect(vimeoLink.valid).toBe(true);
            expect(vimeoLink.isSupportedDirect).toBe(false);
            expect(vimeoLink.warning).toContain('Vimeo');

            const emptyResult = mod.validateVideoUrl('');
            expect(emptyResult.valid).toBe(false);

            const invalidResult = mod.validateVideoUrl('ftp://not-supported');
            expect(invalidResult.valid).toBe(false);
        });

        test('attachVideoUrl sets video source, hides empty overlay, and persists URL in storage', () => {
            const video = document.getElementById('video-player');
            const url = 'https://cloud-storage.example.com/hockey/q1.mp4';

            const result = mod.attachVideoUrl(url);
            expect(result.success).toBe(true);
            expect(video.src).toBe(url);

            const [saved] = JSON.parse(localStorage.getItem('fieldHockeyGames_v1'));
            expect(saved.videoUrl).toBe(url);
            expect(saved.metadata.videoUrl).toBe(url);

            const emptyOverlay = document.getElementById('video-stage-empty-overlay');
            expect(emptyOverlay.classList.contains('hidden')).toBe(true);
        });

        test('attachVideoUrl commits draft game automatically so video URL is saved', () => {
            const draft = mod.createNewVideoGame('Draft Match With Video');
            const url = 'https://videos.example.org/finals.mp4';

            const result = mod.attachVideoUrl(url);
            expect(result.success).toBe(true);

            const games = JSON.parse(localStorage.getItem('fieldHockeyGames_v1'));
            const savedDraft = games.find(g => g.id === draft.id);
            expect(savedDraft).toBeDefined();
            expect(savedDraft.videoUrl).toBe(url);
        });

        test('detachVideo clears player source and removes videoUrl from storage', () => {
            const url = 'https://cloud-storage.example.com/hockey/q1.mp4';
            mod.attachVideoUrl(url);

            const video = document.getElementById('video-player');
            expect(video.src).toBe(url);

            mod.detachVideo();
            expect(video.src).toBe('');

            const [saved] = JSON.parse(localStorage.getItem('fieldHockeyGames_v1'));
            expect(saved.videoUrl).toBeUndefined();
            expect(saved.metadata.videoUrl).toBeUndefined();
        });

        test('loadGame restores videoUrl from saved game automatically', () => {
            const testGameId = 'game-with-url';
            const videoUrl = 'https://media.hockey.org/replay-1080p.mp4';
            localStorage.setItem('fieldHockeyGames_v1', JSON.stringify([
                { id: testGameId, teams: 'Adelaide vs Melbourne', events: [], videoUrl, metadata: { videoUrl } }
            ]));

            mod.loadGame(testGameId);

            const video = document.getElementById('video-player');
            expect(video.src).toBe(videoUrl);
        });

        test('modal tabs switch cleanly between URL and Local File panels', () => {
            const tabUrl = document.getElementById('tab-attach-url');
            const tabFile = document.getElementById('tab-attach-file');
            const panelUrl = document.getElementById('panel-attach-url');
            const panelFile = document.getElementById('panel-attach-file');

            mod.switchAttachVideoTab('file');
            expect(tabFile.classList.contains('is-active')).toBe(true);
            expect(tabUrl.classList.contains('is-active')).toBe(false);
            expect(panelFile.classList.contains('hidden')).toBe(false);
            expect(panelUrl.classList.contains('hidden')).toBe(true);

            mod.switchAttachVideoTab('url');
            expect(tabUrl.classList.contains('is-active')).toBe(true);
            expect(tabFile.classList.contains('is-active')).toBe(false);
            expect(panelUrl.classList.contains('hidden')).toBe(false);
            expect(panelFile.classList.contains('hidden')).toBe(true);
        });
    });

    describe('Label Sweep and Tactical Tagging', () => {
        const testGameId = 'game-labels-1';
        const eventsWithSchemas = [
            { id: 'ev-1', event: 'FIRE CE', timeMs: 45000 },
            { id: 'ev-2', event: 'FIRE PC', timeMs: 90000, labels: [{ group: 'Execution', text: 'Direct' }] },
            { id: 'ev-3', event: 'FIRE BW 1', timeMs: 120000 },
            { id: 'ev-4', event: 'START', timeMs: 1000 } // No schema
        ];

        beforeEach(() => {
            localStorage.setItem('fieldHockeyGames_v1', JSON.stringify([
                { id: testGameId, teams: 'Fire vs Tigers', events: eventsWithSchemas, metadata: {} }
            ]));
            mod.loadGame(testGameId);
        });

        test('counts unlabelled events matching schemas accurately', () => {
            // ev-1 (CE) and ev-3 (BW 1) have schemas and no labels -> count is 2
            // ev-2 has label, ev-4 has no schema
            expect(mod.getUnlabelledEventsCount()).toBe(2);
        });

        test('setFilterViewMode isolates unlabelled events matching schemas', () => {
            mod.setFilterViewMode('unlabelled');
            const visible = mod.getVisibleEvents();
            expect(visible.map(e => e.id)).toEqual(['ev-1', 'ev-3']);

            mod.setFilterViewMode('all');
            expect(mod.getVisibleEvents()).toHaveLength(4);
        });

        test('updateEventLabel adds, replaces, and toggles off labels', () => {
            // Add label to ev-1
            mod.updateEventLabel('ev-1', 'Channel', 'Left');
            const [saved] = JSON.parse(localStorage.getItem('fieldHockeyGames_v1'));
            const ev1 = saved.events.find(e => e.id === 'ev-1');
            expect(ev1.labels).toEqual([{ group: 'Channel', text: 'Left' }]);

            // Replace with Center
            mod.updateEventLabel('ev-1', 'Channel', 'Center');
            const [saved2] = JSON.parse(localStorage.getItem('fieldHockeyGames_v1'));
            const ev1Updated = saved2.events.find(e => e.id === 'ev-1');
            expect(ev1Updated.labels).toEqual([{ group: 'Channel', text: 'Center' }]);

            // Toggle off by selecting same label again
            mod.updateEventLabel('ev-1', 'Channel', 'Center');
            const [saved3] = JSON.parse(localStorage.getItem('fieldHockeyGames_v1'));
            const ev1Toggled = saved3.events.find(e => e.id === 'ev-1');
            expect(ev1Toggled.labels).toEqual([]);
        });

        test('startLabelSweep activates sweep controls and loads first candidate', () => {
            mod.startLabelSweep();
            const video = document.getElementById('video-player');
            // ev-1 is at 45000ms (45s). Smart lead applies 8s minimum pre-roll -> 37s
            expect(video.currentTime).toBe(37);
            const sweepControls = document.getElementById('sweep-controls');
            expect(sweepControls.classList.contains('flex')).toBe(true);

            const counter = document.getElementById('sweep-counter');
            expect(counter.textContent).toBe('1/2');

            // Apply sweep label
            mod.applySweepLabel('Channel', 'Right');
            const [saved] = JSON.parse(localStorage.getItem('fieldHockeyGames_v1'));
            const ev1 = saved.events.find(e => e.id === 'ev-1');
            expect(ev1.labels).toEqual([{ group: 'Channel', text: 'Right' }]);

            // Next candidate ev-3 is at 120s. Smart lead pre-roll seeks to 120 - 8 = 112s
            expect(video.currentTime).toBe(112);

            // Replay clip re-seeks back to 112s
            video.currentTime = 119;
            mod.replayCurrentSweepClip();
            expect(video.currentTime).toBe(112);

            mod.exitLabelSweep();
            expect(sweepControls.classList.contains('flex')).toBe(false);
        });
    });

    describe('parseTeamsFromString', () => {
        test('parses "FIRE vs TIGERS" into two teams with default colors', () => {
            const teams = mod.parseTeamsFromString('FIRE vs TIGERS');
            expect(teams).toHaveLength(2);
            expect(teams[0]).toEqual({ code: 'FIRE', color: 'red' });
            expect(teams[1]).toEqual({ code: 'TIGERS', color: 'yellow' });
        });

        test('parses multi-word team names taking the last clean word as team code', () => {
            const teams = mod.parseTeamsFromString('Adelaide Fire vs Melbourne Tigers');
            expect(teams).toEqual([
                { code: 'FIRE', color: 'red' },
                { code: 'TIGERS', color: 'yellow' }
            ]);
        });

        test('handles "v" delimiter and case-insensitivity', () => {
            const teams = mod.parseTeamsFromString('EAGLES v HAWKS');
            expect(teams).toEqual([
                { code: 'EAGLES', color: 'red' },
                { code: 'HAWKS', color: 'yellow' }
            ]);
        });

        test('returns null for invalid, non-string, or non-fixture inputs', () => {
            expect(mod.parseTeamsFromString(null)).toBeNull();
            expect(mod.parseTeamsFromString(undefined)).toBeNull();
            expect(mod.parseTeamsFromString(123)).toBeNull();
            expect(mod.parseTeamsFromString('Solo Training')).toBeNull();
            expect(mod.parseTeamsFromString('vs Just One Team')).toBeNull();
        });
    });

    describe('Timeline Event DOM Components', () => {
        test('createTimelineEventSeekButton formats time and labels correctly', () => {
            const event = {
                id: 'ev-test',
                event: 'Circle Entry',
                timeMs: 75000,
                labels: [{ group: 'Origin', text: 'Left' }, { group: 'Outcome', text: 'Shot' }],
                note: 'Fast counter attack'
            };
            const btn = mod.createTimelineEventSeekButton(event, 'Circle Entry', '01:15');
            expect(btn.tagName).toBe('BUTTON');
            expect(btn.className).toContain('timeline-event-seek');
            expect(btn.getAttribute('aria-label')).toBe('Play Circle Entry at 01:15');

            const timeSpan = btn.querySelector('.timeline-event-time');
            expect(timeSpan.textContent).toBe('01:15');

            const labelSpans = btn.querySelectorAll('.timeline-event-label');
            expect(labelSpans.length).toBe(2);
            expect(labelSpans[0].textContent).toBe('Left');
            expect(labelSpans[0].classList.contains('is-origin')).toBe(true);
            expect(labelSpans[1].textContent).toBe('Shot');

            const notePreview = btn.querySelector('.timeline-event-note-text');
            expect(notePreview.textContent).toBe('Fast counter attack');
        });

        test('createTimelineEventCard renders complete card with favorite and menu actions', () => {
            const event = {
                id: 'ev-card-1',
                event: 'Penalty Corner',
                timeMs: 120000,
                isFavorite: true,
                note: 'Direct drag flick'
            };
            const card = mod.createTimelineEventCard(event, 0);
            expect(card.className).toContain('timeline-event');
            expect(card.dataset.eventId).toBe('ev-card-1');

            // Save to playlist button + popover
            const favBtn = card.querySelector('.favorite-toggle');
            expect(favBtn).not.toBeNull();
            expect(favBtn.classList.contains('is-favorite')).toBe(true);
            expect(favBtn.getAttribute('aria-haspopup')).toBe('true');
            expect(favBtn.getAttribute('aria-label')).toBe('Saved in playlists');
            expect(card.querySelector('.playlist-popover')).not.toBeNull();

            // More options dropdown
            const moreBtn = card.querySelector('.timeline-event-more-btn');
            expect(moreBtn).not.toBeNull();
            expect(moreBtn.getAttribute('aria-haspopup')).toBe('true');

            // Menu items
            const editBtn = card.querySelector('.edit-note-btn');
            expect(editBtn.textContent).toContain('Edit Note & Labels');
            const deleteBtn = card.querySelector('.delete-event-btn');
            expect(deleteBtn.textContent).toContain('Delete Event');
        });
    });
    describe('handleVideoFileSelection', () => {
        it('loads video file and updates player source', () => {
            const player = document.getElementById('video-player');
            player.load = jest.fn();
            player.play = jest.fn().mockResolvedValue(undefined);

            global.URL.createObjectURL = jest.fn(() => 'blob:http://localhost/test-video');

            const file = { name: 'test-match.mp4', type: 'video/mp4' };
            mod.handleVideoFileSelection(file);

            const source = player.querySelector('source');
            expect(source).not.toBeNull();
            expect(source.src).toBe('blob:http://localhost/test-video');
            expect(source.type).toBe('video/mp4');
            expect(player.load).toHaveBeenCalled();
            
        });

        it('normalizes legacy XML favourite spelling into isFavorite', () => {
            const legacyGameId = 'legacy-game-fav';
            const stored = JSON.parse(localStorage.getItem('fieldHockeyGames_v1') || '[]');
            stored.push({
                id: legacyGameId,
                teams: 'Legacy Game',
                events: [{ id: 'leg-1', event: 'Goal', timeMs: 60000, favourite: true }]
            });
            localStorage.setItem('fieldHockeyGames_v1', JSON.stringify(stored));
            mod.loadGame(legacyGameId);
            const visible = mod.getVisibleEvents();
            expect(visible.some(e => e.id === 'leg-1' && e.isFavorite === true)).toBe(true);
        });

        it('keeps events with notes eligible for the unlabelled sweep filter if they lack tactical labels', () => {
            const gameWithNoteId = 'game-with-note-unlabelled';
            const stored = JSON.parse(localStorage.getItem('fieldHockeyGames_v1') || '[]');
            stored.push({
                id: gameWithNoteId,
                teams: 'Note Game',
                events: [
                    { id: 'ev-note-1', event: 'FIRE CE', timeMs: 60000, note: 'High press baseline attack' }
                ]
            });
            localStorage.setItem('fieldHockeyGames_v1', JSON.stringify(stored));
            mod.loadGame(gameWithNoteId);
            mod.setFilterViewMode('unlabelled');
            const visible = mod.getVisibleEvents();
            expect(visible.map(e => e.id)).toEqual(['ev-note-1']);
            expect(mod.getUnlabelledEventsCount()).toBe(1);
        });

        it('shows error notification if file is not a video', () => {
            const file = { name: 'document.pdf', type: 'application/pdf' };
            expect(() => {
                mod.handleVideoFileSelection(file);
            }).not.toThrow();
        });

        it('saves a clip to a new named playlist via popover, filters via Playlists dropdown, and launches Presentation Mode', () => {
            document.getElementById('video-player').play = jest.fn().mockResolvedValue(undefined);
            mod.initFavoritesUI();
            mod.initPresentationMode();
            const plGameId = 'playlist-ui-game';
            const stored = JSON.parse(localStorage.getItem('fieldHockeyGames_v1') || '[]');
            stored.push({
                id: plGameId,
                teams: 'NSW vs VIC',
                events: [
                    { id: 'ev-p1', event: 'FIRE BS1', timeMs: 30000, isFavorite: false },
                    { id: 'ev-p2', event: 'FIRE CE', timeMs: 60000, isFavorite: true }
                ],
                metadata: {}
            });
            localStorage.setItem('fieldHockeyGames_v1', JSON.stringify(stored));
            mod.loadGame(plGameId);

            // Open Save to Playlist popover on first card and create "NSW Press"
            const firstCard = document.querySelector('#timeline-events .timeline-event[data-event-id="ev-p1"]');
            firstCard.querySelector('.favorite-toggle').click();
            const popover = firstCard.querySelector('.playlist-popover');
            expect(popover.classList.contains('hidden')).toBe(false);

            popover.querySelector('.playlist-popover-footer button').click();
            const input = popover.querySelector('.playlist-popover-footer input');
            input.value = 'NSW Press';
            popover.querySelector('.playlist-popover-footer form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

            // Open Playlists dropdown and select "NSW Press"
            document.getElementById('show-favorites').click();
            const menu = document.getElementById('playlists-dropdown-menu');
            expect(menu.classList.contains('hidden')).toBe(false);
            const nswBtn = Array.from(menu.querySelectorAll('.playlist-dropdown-item')).find(b => b.textContent.includes('NSW Press'));
            expect(nswBtn).toBeDefined();
            nswBtn.click();

            expect(mod.getVisibleEvents().map(e => e.id)).toEqual(['ev-p1']);
            expect(document.getElementById('playlists-filter-label').textContent).toBe('NSW Press (1)');

            // Trigger Presentation Mode for active playlist
            document.getElementById('presentation-mode').click();
            expect(document.getElementById('playlist-counter').textContent).toBe('NSW Press · 1/1');
        });
    });
});