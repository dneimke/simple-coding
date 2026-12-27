/**
 * @jest-environment jsdom
 */
import { createListRow } from '../../../src/components/ui/eventListPanel.js';

describe('eventListPanel', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
    });

    test('renders 44px compact row with active state and escapes untrusted title text', () => {
        const onSelect = jest.fn();
        const row = createListRow({
            timestamp: '01:08',
            title: '<img src=x onerror=alert(1)>FIRE CE',
            isActive: true,
            onSelect
        });
        document.body.append(row);

        expect(row.classList.contains('list-row')).toBe(true);
        expect(row.classList.contains('is-active')).toBe(true);
        expect(row.getAttribute('aria-current')).toBe('true');
        expect(row.querySelector('img')).toBeNull();
        expect(row.textContent).toContain('01:08');
        expect(row.textContent).toContain('<img src=x onerror=alert(1)>FIRE CE');

        row.click();
        expect(onSelect).toHaveBeenCalledTimes(1);
    });

    test('does not trigger row selection when clicking a trailing action button', () => {
        const onSelect = jest.fn();
        const onAction = jest.fn();
        const actionBtn = document.createElement('button');
        actionBtn.type = 'button';
        actionBtn.className = 'list-row-action';
        actionBtn.textContent = 'Flag';
        actionBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            onAction();
        });

        const row = createListRow({
            timestamp: '02:00',
            title: 'Tigers A25E',
            isActive: false,
            trailingNodes: [actionBtn],
            onSelect
        });

        actionBtn.click();
        expect(onAction).toHaveBeenCalledTimes(1);
        expect(onSelect).not.toHaveBeenCalled();
    });
});
