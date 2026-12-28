/**
 * Tests for the Export XML functionality in Game Card component
 */
import { createGameCard } from '../../../src/components/ui/card.js';
import { escapeXml } from '../../../src/utils/formatUtils.js';
import { generateGameXml } from '../../../src/utils/xmlUtils.js';

// Mock dependencies
jest.mock('../../../src/utils/formatUtils.js', () => ({
    escapeXml: jest.fn(str => str)
}));

// Mock XML utils
jest.mock('../../../src/utils/xmlUtils.js', () => ({
    generateGameXml: jest.fn((game) => {
        return `<?xml version="1.0" encoding="utf-8"?>
<file>
  <ALL_INSTANCES>
${game.events.map((event, i) => `    <instance><ID>${i + 1}</ID><code>${event.event}</code></instance>`).join('\n')}
  </ALL_INSTANCES>
  <ROWS />
</file>`;
    }),
    getInvalidEvents: jest.fn((game) => [])
}));

// Mock button creation function
jest.mock('../../../src/components/ui/button.js');

// Review and the More menu live in the card's .saved-game-actions row
const getActions = (card) =>
    card.append.mock.calls[0].find(el => el.className === 'saved-game-actions').append.mock.calls[0];

const findReviewButton = (card) => getActions(card).find(el => el.textContent === 'Review');

const getMenuParts = (card) => {
    const wrapper = getActions(card).find(el => el.className === 'saved-game-more');
    const [toggle, menu] = wrapper.append.mock.calls[0];
    const children = menu.append.mock.calls[0];
    return {
        toggle,
        menu,
        items: children.filter(el => el.tagName === 'BUTTON'),
        dividers: children.filter(el => el.tagName === 'HR')
    };
};

const findMenuItem = (card, text) => getMenuParts(card).items.find(el => el.textContent === text);

// Set up before tests run
beforeAll(() => {
    // Mock DOM methods
    document.createElement = jest.fn().mockImplementation(tag => {
        const element = {
            tagName: tag.toUpperCase(),
            className: '',
            textContent: '',
            innerHTML: '',
            setAttribute: jest.fn(),
            appendChild: jest.fn(),
            append: jest.fn(),
            addEventListener: jest.fn(),
            querySelector: jest.fn(() => null),
            focus: jest.fn(),
            classList: {
                add: jest.fn(),
                remove: jest.fn()
            },
            style: {},
            href: '',
            download: '',
            click: jest.fn()
        };
        return element;
    });

    // Mock getElementById to return a simple element object for modal controls
    document.getElementById = jest.fn().mockImplementation((id) => {
        return {
            id,
            onclick: null,
            classList: {
                add: jest.fn(),
                remove: jest.fn()
            },
            innerHTML: ''
        };
    });

    // Set up mock implementation for button
    const { createButton, createIconButton } = require('../../../src/components/ui/button.js');
    createButton.mockImplementation(options => {
        const mockButton = document.createElement('button');
        mockButton.textContent = options.text;
        mockButton.className = options.className || '';
        mockButton.onclick = options.onClick;
        return mockButton;
    });
    createIconButton.mockImplementation(({ ariaLabel }) => {
        const mockButton = document.createElement('button');
        mockButton.setAttribute('aria-label', ariaLabel);
        return mockButton;
    });
});

// Mock URL.createObjectURL and URL.revokeObjectURL
global.URL = {
    createObjectURL: jest.fn(() => 'blob:mock-url'),
    revokeObjectURL: jest.fn()
};

// Mock Blob
global.Blob = jest.fn(content => ({
    content,
    size: 100,
    type: 'application/xml'
}));

describe('Export XML Functionality', () => {
    let mockGame;
    let mockHandlers;

    beforeEach(() => {
        jest.clearAllMocks();
        jest.useFakeTimers(); // Use fake timers

        // Set up a mock game
        mockGame = {
            teams: 'Test Team vs Opponent',
            timestamp: '2025-05-10T14:30:00Z',
            events: [
                { event: 'GOAL_FOR', timeMs: 60000 },
                { event: 'FOUL', timeMs: 120000 }
            ]
        }; mockHandlers = {
            onRename: jest.fn(),
            onDelete: jest.fn()
        };

        // Ensure document.body.appendChild and removeChild are mocked
        document.body.appendChild = jest.fn();
        document.body.removeChild = jest.fn();
    });

    test('Export events is an item in the More menu', () => {
        const card = createGameCard({
            game: mockGame,
            index: 0,
            ...mockHandlers
        });

        expect(findMenuItem(card, 'Export events')).toBeDefined();
    });

    test('Export events click should generate XML file and trigger download', () => {
        const card = createGameCard({
            game: mockGame,
            index: 0,
            ...mockHandlers
        });

        const exportButton = findMenuItem(card, 'Export events');

        // Simulate click on export button
        const mockStopPropagation = jest.fn();
        exportButton.onclick({ stopPropagation: mockStopPropagation });

        // Verify stopPropagation was called
        expect(mockStopPropagation).toHaveBeenCalled();

        // Verify that generateGameXml was called with the correct parameters
        expect(generateGameXml).toHaveBeenCalledWith(mockGame, 1); // index + 1 = 0 + 1 = 1

        // Verify Blob was created with the Sportscode document
        expect(global.Blob).toHaveBeenCalled();
        const [[blobContent]] = global.Blob.mock.calls[0];
        expect(blobContent).toContain('<file>');
        expect(blobContent).toContain('<ALL_INSTANCES>');
        expect(blobContent).toContain('<ROWS />');

        // Verify URL.createObjectURL was called
        expect(URL.createObjectURL).toHaveBeenCalled();

        // Verify a download was triggered
        expect(document.createElement).toHaveBeenCalledWith('a');
        const anchorElement = document.createElement.mock.results.find(
            r => r.value && r.value.tagName === 'A'
        ).value;

        expect(anchorElement.href).toBe('blob:mock-url'); expect(anchorElement.download).toBe('test-team-vs-opponent.xml');
        expect(anchorElement.click).toHaveBeenCalled();

        // Test cleanup (setTimeout would be called)
        expect(document.body.appendChild).toHaveBeenCalled();

        // Run the setTimeout callback
        jest.runAllTimers();
    });
});

describe('Saved game actions', () => {
    const game = {
        teams: 'Test Team vs Opponent',
        timestamp: '2025-05-10T14:30:00Z',
        events: [{ event: 'GOAL_FOR', timeMs: 60000 }]
    };

    let handlers;

    beforeEach(() => {
        jest.clearAllMocks();
        handlers = {
            onSelect: jest.fn(),
            onContinueCoding: jest.fn(),
            onSequenceTrial: jest.fn(),
            onViewLog: jest.fn(),
            onRename: jest.fn(),
            onDelete: jest.fn()
        };
    });

    test('the Review button uses secondary styling to keep Create Match as the primary CTA', () => {
        const { createButton } = require('../../../src/components/ui/button.js');
        createButton.mockClear();
        createGameCard({ game, index: 0, ...handlers });
        const reviewBtnCall = createButton.mock.calls.find(([opts]) => opts && opts.text === 'Review');
        expect(reviewBtnCall).toBeDefined();
        expect(reviewBtnCall[0].type).toBe('secondary');
    });

    test('the row shows Review, Key Sequences, and the More toggle', () => {
        const card = createGameCard({ game, index: 0, ...handlers });

        const actions = getActions(card);
        expect(actions).toHaveLength(3);
        expect(actions[0].textContent).toBe('Review');
        expect(actions[1].textContent).toBe('Key Sequences');
        expect(actions[2].className).toBe('saved-game-more');
    });

    test('Review opens the game and stops propagation', () => {
        const card = createGameCard({ game, index: 0, ...handlers });

        const stopPropagation = jest.fn();
        findReviewButton(card).onclick({ stopPropagation });

        expect(stopPropagation).toHaveBeenCalled();
        expect(handlers.onSelect).toHaveBeenCalledTimes(1);
    });

    test('Review is not rendered without an onSelect handler', () => {
        const { onSelect, ...rest } = handlers;
        const card = createGameCard({ game, index: 0, ...rest });
        expect(findReviewButton(card)).toBeUndefined();
    });

    test('the menu starts hidden and lists grouped actions with dividers', () => {
        const onMatchReport = jest.fn();
        const card = createGameCard({ game, index: 0, ...handlers, onMatchReport });

        const { toggle, menu, items, dividers } = getMenuParts(card);
        expect(menu.className).toContain('hidden');
        expect(toggle.setAttribute).toHaveBeenCalledWith('aria-expanded', 'false');
        expect(toggle.setAttribute).toHaveBeenCalledWith('aria-label', 'More actions for Test Team vs Opponent');
        expect(items.map(item => item.textContent)).toEqual([
            'Continue coding',
            'Match report',
            'View log',
            'Export events',
            'Edit match',
            'Delete'
        ]);
        expect(dividers).toHaveLength(2);
        expect(findMenuItem(card, 'Delete').className).toContain('saved-game-menu-item-danger');
    });

    test('omits leading or consecutive dividers when optional open-group handlers are absent', () => {
        const card = createGameCard({
            game,
            index: 0,
            onSelect: handlers.onSelect,
            onRename: handlers.onRename,
            onDelete: handlers.onDelete
        });

        const { items, dividers } = getMenuParts(card);
        expect(items.map(item => item.textContent)).toEqual([
            'Export events',
            'Edit match',
            'Delete'
        ]);
        expect(dividers).toHaveLength(1);
    });

    test('elevated Key Sequences button calls onSequenceTrial and stops propagation', () => {
        const card = createGameCard({ game, index: 0, ...handlers });
        const actions = card.append.mock.calls[0].find(el => el.className === 'saved-game-actions');
        const seqBtn = actions.append.mock.calls[0].find(el => el.className?.includes('saved-game-sequences'));
        expect(seqBtn).toBeDefined();

        const stopPropagation = jest.fn();
        seqBtn.onclick({ stopPropagation });
        expect(stopPropagation).toHaveBeenCalled();
        expect(handlers.onSequenceTrial).toHaveBeenCalled();
    });

    test('Match report is in the More menu and calls onMatchReport', () => {
        const onMatchReport = jest.fn();
        const card = createGameCard({ game, index: 0, ...handlers, onMatchReport });
        const reportItem = findMenuItem(card, 'Match report');
        expect(reportItem).toBeDefined();

        const stopPropagation = jest.fn();
        reportItem.onclick({ stopPropagation });
        expect(stopPropagation).toHaveBeenCalled();
        expect(onMatchReport).toHaveBeenCalledTimes(1);
    });

    test('the toggle opens and closes the menu', () => {
        const card = createGameCard({ game, index: 0, ...handlers });
        const { toggle, menu } = getMenuParts(card);

        toggle.onclick({ stopPropagation: jest.fn() });
        expect(menu.classList.remove).toHaveBeenCalledWith('hidden');
        expect(toggle.setAttribute).toHaveBeenCalledWith('aria-expanded', 'true');

        toggle.onclick({ stopPropagation: jest.fn() });
        expect(menu.classList.add).toHaveBeenCalledWith('hidden');
    });

    test('Sequences button is not rendered without an onSequenceTrial handler', () => {
        const { onSequenceTrial, ...rest } = handlers;
        const card = createGameCard({ game, index: 0, ...rest });
        const actions = card.append.mock.calls[0].find(el => el.className === 'saved-game-actions');
        const seqBtn = actions.append.mock.calls[0].find(el => el.className?.includes('saved-game-sequences'));
        expect(seqBtn).toBeUndefined();
    });

    test('Continue coding is not listed without an onContinueCoding handler', () => {
        const { onContinueCoding, ...rest } = handlers;
        const card = createGameCard({ game, index: 0, ...rest });
        expect(findMenuItem(card, 'Continue coding')).toBeUndefined();
    });

    test('View log is not listed without an onViewLog handler', () => {
        const { onViewLog, ...rest } = handlers;
        const card = createGameCard({ game, index: 0, ...rest });
        expect(findMenuItem(card, 'View log')).toBeUndefined();
    });

    test('Import events… is listed when onAppendXml handler is provided', () => {
        const onAppendXml = jest.fn();
        const card = createGameCard({ game, index: 0, ...handlers, onAppendXml });
        expect(findMenuItem(card, 'Import events…')).toBeDefined();

        const stopPropagation = jest.fn();
        findMenuItem(card, 'Import events…').onclick({ stopPropagation });
        expect(stopPropagation).toHaveBeenCalled();
        expect(onAppendXml).toHaveBeenCalled();
    });

    test.each([
        ['Continue coding', 'onContinueCoding'],
        ['View log', 'onViewLog'],
        ['Edit match', 'onRename'],
        ['Delete', 'onDelete']
    ])('%s calls %s and stops propagation', (text, handlerName) => {
        const card = createGameCard({ game, index: 0, ...handlers });

        const stopPropagation = jest.fn();
        findMenuItem(card, text).onclick({ stopPropagation });

        expect(stopPropagation).toHaveBeenCalled();
        expect(handlers[handlerName]).toHaveBeenCalledTimes(1);
    });

    test('menu handles ArrowDown, ArrowUp, and non-arrow keys', () => {
        const card = createGameCard({ game, index: 0, ...handlers });
        const { menu, items } = getMenuParts(card);

        const spy = jest.spyOn(document, 'activeElement', 'get').mockReturnValue(items[0]);
        const preventDefault = jest.fn();
        menu.onkeydown({ key: 'ArrowDown', preventDefault });
        expect(preventDefault).toHaveBeenCalled();
        expect(items[1].focus).toHaveBeenCalled();

        menu.onkeydown({ key: 'ArrowUp', preventDefault });
        expect(items[items.length - 1].focus).toHaveBeenCalled();

        const preventDefault2 = jest.fn();
        menu.onkeydown({ key: 'Escape', preventDefault: preventDefault2 });
        expect(preventDefault2).not.toHaveBeenCalled();
        spy.mockRestore();
    });

    test('renders invalid events warning and displays modal content when clicked', () => {
        const { getInvalidEvents } = require("../../../src/utils/xmlUtils.js");
        getInvalidEvents.mockReturnValueOnce([
            { event: { event: "GOAL", timeMs: 12000 }, idx: 0 },
            { event: { event: null, timeMs: "invalid" }, idx: 1 }
        ]);

        const modalDiv = { classList: { remove: jest.fn(), add: jest.fn() } };
        const listDiv = { innerHTML: "" };
        const origGetElementById = document.getElementById;
        document.getElementById = jest.fn((id) => {
            if (id === "invalid-events-modal") return modalDiv;
            if (id === "invalid-events-list") return listDiv;
            return { classList: { add: jest.fn(), remove: jest.fn() } };
        });

        createGameCard({ game, index: 0, ...handlers });
        const createdButtons = document.createElement.mock.results
            .map(r => r.value)
            .filter(el => el && el.className === "link-button saved-game-issues");
        expect(createdButtons.length).toBeGreaterThan(0);
        createdButtons[0].onclick({ stopPropagation: jest.fn() });

        expect(modalDiv.classList.remove).toHaveBeenCalledWith("hidden");
        expect(listDiv.innerHTML).toContain("Event #1");
        expect(listDiv.innerHTML).toContain("Event #2");
        expect(listDiv.innerHTML).toContain("(missing name)");
        expect(listDiv.innerHTML).toContain("(invalid time)");
        document.getElementById = origGetElementById;
    });

    test('renders Match report in the overflow menu rather than as a primary card button', () => {
        const onMatchReport = jest.fn();
        const cardWithReport = createGameCard({ game, index: 0, ...handlers, onMatchReport });
        const reportBtn = getActions(cardWithReport).find(el => el.textContent === 'Report');

        expect(reportBtn).toBeUndefined();
        expect(findMenuItem(cardWithReport, 'Match report')).toBeDefined();

        const cardWithoutReport = createGameCard({ game, index: 0, ...handlers });
        expect(getActions(cardWithoutReport).find(el => el.textContent === 'Report')).toBeUndefined();
        expect(findMenuItem(cardWithoutReport, 'Match report')).toBeUndefined();
    });
});
