import { describe, expect, test, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent, { PointerEventsCheckLevel } from '@testing-library/user-event';
import { useIsMobile } from '~/hooks/use-is-mobile';
import {
  ResponsiveMenu,
  ResponsiveMenuItem,
  ResponsiveMenuSeparator,
  ResponsiveMenuSub,
} from './responsive-menu';

vi.mock('~/hooks/use-is-mobile');

function renderMenu({ onMove = vi.fn(), onDelete = vi.fn() } = {}) {
  return render(
    <ResponsiveMenu title="Quarterly planning notes" iconTitle="Item options">
      <ResponsiveMenuItem icon="pin">Pin</ResponsiveMenuItem>
      <ResponsiveMenuSub icon="space" label="Move to">
        <ResponsiveMenuItem icon="space" onSelect={onMove}>
          Work
        </ResponsiveMenuItem>
        <ResponsiveMenuSeparator />
        <ResponsiveMenuItem icon="create-space">New folder…</ResponsiveMenuItem>
      </ResponsiveMenuSub>
      <ResponsiveMenuSeparator />
      <ResponsiveMenuItem icon="trash" color="danger" onSelect={onDelete}>
        Delete
      </ResponsiveMenuItem>
    </ResponsiveMenu>,
  );
}

/*
 * The dropdown hides itself while happy-dom reports its trigger as
 * detached, which takes the accessible names along, so its items are
 * found among the hidden elements by their text, and clicked although
 * they do not take the pointer.
 */
function queryMenuItem(name: string, container: HTMLElement = document.body) {
  return within(container)
    .queryAllByRole('menuitem', { hidden: true })
    .find(item => item.textContent === name);
}

function menuItem(name: string, container?: HTMLElement) {
  const item = queryMenuItem(name, container);
  expect(item).toBeDefined();
  return item!;
}

describe('ResponsiveMenu', () => {
  describe('as a dropdown', () => {
    test('opens the submenu beside the menu', async () => {
      vi.mocked(useIsMobile).mockReturnValue(false);
      const user = userEvent.setup({
        pointerEventsCheck: PointerEventsCheckLevel.Never,
      });
      renderMenu();

      await user.click(screen.getByRole('button', { name: 'Item options' }));
      const trigger = menuItem('Move to');

      expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
      expect(queryMenuItem('Work')).toBeUndefined();

      await user.click(trigger);

      const submenu = screen.getAllByRole('menu', { hidden: true })[1];
      expect(menuItem('Work', submenu)).toBeInTheDocument();
      expect(within(submenu).getByRole('separator', { hidden: true }))
        .toBeInTheDocument();
    });

    test('reaches the submenu by keyboard', async () => {
      vi.mocked(useIsMobile).mockReturnValue(false);
      const user = userEvent.setup({
        pointerEventsCheck: PointerEventsCheckLevel.Never,
      });
      const onMove = vi.fn();
      renderMenu({ onMove });

      screen.getByRole('button', { name: 'Item options' }).focus();
      await user.keyboard('{Enter}{ArrowDown}{ArrowRight}');
      expect(menuItem('Work')).toHaveFocus();
      await user.keyboard('{Enter}');

      expect(onMove).toHaveBeenCalledOnce();
      expect(screen.queryByRole('menu', { hidden: true }))
        .not.toBeInTheDocument();
    });
  });

  describe('as a sheet', () => {
    test('lists the submenu in place under its label', async () => {
      vi.mocked(useIsMobile).mockReturnValue(true);
      const user = userEvent.setup();
      renderMenu();

      await user.click(screen.getByRole('button', { name: 'Item options' }));

      const sheet = screen.getByRole('dialog');
      expect(within(sheet).getByRole('heading'))
        .toHaveTextContent('Quarterly planning notes');
      const group = within(sheet).getByRole('group', { name: 'Move to' });
      expect(within(group).getByRole('button', { name: 'Work' }))
        .toBeInTheDocument();
      expect(within(group).getByRole('button', { name: 'New folder…' }))
        .toBeInTheDocument();
      expect(within(group).queryByRole('separator')).not.toBeInTheDocument();
    });

    test('closes after an item was picked', async () => {
      vi.mocked(useIsMobile).mockReturnValue(true);
      const user = userEvent.setup();
      const onDelete = vi.fn();
      renderMenu({ onDelete });

      await user.click(screen.getByRole('button', { name: 'Item options' }));
      await user.click(screen.getByRole('button', { name: 'Delete' }));

      expect(onDelete).toHaveBeenCalledOnce();
      await vi.waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });
  });
});
