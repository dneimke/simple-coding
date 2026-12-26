import { validateEditMatch, openEditMatchDialog } from '../../src/components/editMatchDialog.js';

describe('validateEditMatch', () => {
    test('accepts a non-empty title with two distinct palette colours', () => {
        expect(validateEditMatch('FIRE vs TIGERS', ['navy', 'sky'])).toBeNull();
    });

    test('accepts a non-empty title with cleared colours (null)', () => {
        expect(validateEditMatch('FIRE vs TIGERS', null)).toBeNull();
    });

    test('rejects empty or whitespace-only title', () => {
        expect(validateEditMatch('   ', ['red', 'yellow'])).toBe('Enter a match name.');
    });

    test('rejects invalid palette colours and identical team colours', () => {
        expect(validateEditMatch('A vs B', ['not-a-color', 'yellow'])).toBe('Pick valid colours for both teams.');
        expect(validateEditMatch('A vs B', ['red', 'red'])).toBe('Team colours must be different.');
    });
});

describe('openEditMatchDialog', () => {
    beforeEach(() => {
        document.body.innerHTML = `
            <div id="editMatchModal" class="hidden">
                <form id="editMatchForm">
                    <input id="editMatchTitleInput" type="text">
                    <div id="editMatchSwatches1"></div>
                    <div id="editMatchSwatches2"></div>
                    <button id="editMatchClearColors" type="button">Clear colours</button>
                    <p id="editMatchError" class="hidden"></p>
                    <button id="editMatchCancel" type="button">Cancel</button>
                    <button id="editMatchSubmit" type="submit">Save</button>
                </form>
            </div>
        `;
    });

    test('pre-fills title and team colours, updates swatches, and resolves updated values', async () => {
        const promise = openEditMatchDialog({
            teams: 'FIRE vs TIGERS',
            teamColors: ['red', 'yellow']
        }, 0);

        const titleInput = document.getElementById('editMatchTitleInput');
        expect(titleInput.value).toBe('FIRE vs TIGERS');

        titleInput.value = 'NSW vs VIC';
        document.querySelector('#editMatchSwatches1 [aria-label="Team 1 Navy"]').click();
        document.querySelector('#editMatchSwatches2 [aria-label="Team 2 Sky blue"]').click();

        document.getElementById('editMatchForm').dispatchEvent(new Event('submit', { cancelable: true }));
        await expect(promise).resolves.toEqual({ teams: 'NSW vs VIC', teamColors: ['navy', 'sky'] });
    });

    test('supports clearing team colours for a saved match', async () => {
        const promise = openEditMatchDialog({
            teams: 'FIRE vs TIGERS',
            teamColors: ['red', 'yellow']
        }, 0);

        document.getElementById('editMatchClearColors').click();
        document.getElementById('editMatchForm').dispatchEvent(new Event('submit', { cancelable: true }));
        await expect(promise).resolves.toEqual({ teams: 'FIRE vs TIGERS', teamColors: null });
    });

    test('shows inline error on empty title and resolves null on cancel', async () => {
        const promise = openEditMatchDialog({ name: 'Legacy Match' }, 0);
        const titleInput = document.getElementById('editMatchTitleInput');
        titleInput.value = '   ';

        document.getElementById('editMatchForm').dispatchEvent(new Event('submit', { cancelable: true }));
        const errorEl = document.getElementById('editMatchError');
        expect(errorEl.classList.contains('hidden')).toBe(false);
        expect(errorEl.textContent).toBe('Enter a match name.');

        document.getElementById('editMatchCancel').click();
        await expect(promise).resolves.toBeNull();
    });
});
