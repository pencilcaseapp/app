import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DropdownMenu } from './dropdown-menu';
import { DropdownMenuTrigger } from './dropdown-menu-trigger';
import { DropdownMenuPortal } from './dropdown-menu-portal';
import { DropdownMenuContent } from './dropdown-menu-content';
import { DropdownMenuItem } from './dropdown-menu-item';
import { DropdownMenuSeparator } from './dropdown-menu-separator';
import { DropdownMenuSub } from './dropdown-menu-sub';
import { DropdownMenuSubContent } from './dropdown-menu-sub-content';
import { DropdownMenuSubTrigger } from './dropdown-menu-sub-trigger';
import { useIsMobile } from '~/hooks/use-is-mobile';

vi.mock('~/hooks/use-is-mobile', () => ({ useIsMobile: vi.fn(() => false) }));

function renderDropdownMenu(
  { items, defaultOpen, variant }:
    {
      items?: React.ReactNode;
      defaultOpen?: boolean;
      variant?: 'glass' | 'solid';
    } = {},
) {
  const defaultItems = (
    <>
      <DropdownMenuItem as="button">Edit</DropdownMenuItem>
      <DropdownMenuItem as="button">Share</DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem as="button" color="danger">Delete</DropdownMenuItem>
    </>
  );

  return render(
    <DropdownMenu defaultOpen={defaultOpen}>
      <DropdownMenuTrigger />
      <DropdownMenuPortal>
        <DropdownMenuContent
          hideWhenDetached={false}
          variant={variant}
          sheetTitle="Quarterly planning notes"
        >
          {items ?? defaultItems}
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </DropdownMenu>,
  );
}

describe('DropdownMenu', () => {
  beforeEach(() => {
    vi.mocked(useIsMobile).mockReturnValue(false);
  });

  test('renders trigger button', () => {
    renderDropdownMenu();
    expect(screen.getByRole('button')).toBeInTheDocument();
  });

  test('does not show menu content by default', () => {
    renderDropdownMenu();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  test('opens menu on trigger click', async () => {
    const user = userEvent.setup();
    renderDropdownMenu();

    await user.click(screen.getByRole('button'));

    expect(screen.getByRole('menu')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Edit' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Share' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Delete' })).toBeInTheDocument();
  });

  test('closes menu when an item is selected', async () => {
    const user = userEvent.setup();
    renderDropdownMenu();

    await user.click(screen.getByRole('button'));
    await user.click(screen.getByRole('menuitem', { name: 'Edit' }));

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  test('calls onSelect when a menu item is clicked', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();

    renderDropdownMenu({
      items: (
        <DropdownMenuItem as="button" onSelect={onSelect}>Action</DropdownMenuItem>
      ),
    });

    await user.click(screen.getByRole('button'));
    await user.click(screen.getByRole('menuitem', { name: 'Action' }));

    expect(onSelect).toHaveBeenCalledOnce();
  });

  test('renders menu items with the danger color', async () => {
    const user = userEvent.setup();
    renderDropdownMenu();

    await user.click(screen.getByRole('button'));
    const deleteItem = screen.getByRole('menuitem', { name: 'Delete' });

    expect(deleteItem).toHaveClass('text-pca-red-500');
  });

  test('renders a disabled menu item', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();

    renderDropdownMenu({
      items: (
        <DropdownMenuItem as="button" disabled onSelect={onSelect}>
          Disabled action
        </DropdownMenuItem>
      ),
    });

    await user.click(screen.getByRole('button'));
    const item = screen.getByRole('menuitem', { name: 'Disabled action' });

    expect(item).toHaveClass('opacity-30');
    expect(item).toHaveClass('pointer-events-none');
  });

  test('renders a menu item with an icon', async () => {
    const user = userEvent.setup();

    renderDropdownMenu({
      items: (
        <DropdownMenuItem as="button" icon="share">Share</DropdownMenuItem>
      ),
    });

    await user.click(screen.getByRole('button'));
    const menu = screen.getByRole('menu');

    expect(within(menu).getByRole('menuitem', { name: 'Share' })).toBeInTheDocument();
    expect(menu.querySelector('svg')).toBeInTheDocument();
  });

  test('shows loading indicator when isLoading is set', async () => {
    const user = userEvent.setup();

    renderDropdownMenu({
      items: (
        <DropdownMenuItem as="button" isLoading>Saving</DropdownMenuItem>
      ),
    });

    await user.click(screen.getByRole('button'));

    expect(screen.getByRole('status', { name: 'loading' })).toBeInTheDocument();
  });

  test('renders separator between items', async () => {
    const user = userEvent.setup();
    renderDropdownMenu();

    await user.click(screen.getByRole('button'));

    expect(screen.getByRole('separator')).toBeInTheDocument();
  });

  test('supports keyboard navigation', async () => {
    const user = userEvent.setup();
    renderDropdownMenu();

    await user.click(screen.getByRole('button'));
    await user.keyboard('{ArrowDown}');

    const items = screen.getAllByRole('menuitem');
    expect(items.length).toBe(3);
  });

  test('renders the glassy surface by default', async () => {
    const user = userEvent.setup();
    renderDropdownMenu();

    await user.click(screen.getByRole('button'));

    expect(screen.getByRole('menu')).toHaveClass('glass-surface');
  });

  test('renders a solid surface for the solid variant', async () => {
    const user = userEvent.setup();
    renderDropdownMenu({ variant: 'solid' });

    await user.click(screen.getByRole('button'));
    const menu = screen.getByRole('menu');

    expect(menu).not.toHaveClass('glass-surface');
    expect(menu).toHaveClass('bg-pca-white');
    expect(menu).toHaveClass('dark:bg-pca-grey-800');
    expect(menu).toHaveClass('border');
  });

  test('passes the solid variant down to items and separators', async () => {
    const user = userEvent.setup();
    renderDropdownMenu({ variant: 'solid' });

    await user.click(screen.getByRole('button'));

    expect(screen.getByRole('menuitem', { name: 'Edit' }))
      .toHaveClass('hover:bg-pca-grey-200!');
    expect(screen.getByRole('separator'))
      .toHaveClass('bg-pca-grey-200!');
  });

  test('renders trailing content on a menu item', async () => {
    const user = userEvent.setup();

    renderDropdownMenu({
      items: (
        <DropdownMenuItem as="button" trailing={<span>⌘S</span>}>
          Save
        </DropdownMenuItem>
      ),
    });

    await user.click(screen.getByRole('button'));
    const item = screen.getByRole('menuitem', { name: 'Save ⌘S' });

    expect(within(item).getByText('⌘S')).toBeInTheDocument();
  });

  test('closes menu on Escape', async () => {
    const user = userEvent.setup();
    renderDropdownMenu();

    await user.click(screen.getByRole('button'));
    expect(screen.getByRole('menu')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  test('stays a dropdown inside the sheet of another menu', async () => {
    vi.mocked(useIsMobile).mockReturnValue(true);
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    render(
      <DropdownMenu defaultOpen>
        <DropdownMenuTrigger />
        <DropdownMenuPortal>
          <DropdownMenuContent sheetTitle="Household" />
        </DropdownMenuPortal>
        <DropdownMenu isDropdownOnMobile>
          <DropdownMenuTrigger iconTitle="Options for Ada" />
          <DropdownMenuPortal>
            <DropdownMenuContent hideWhenDetached={false}>
              <DropdownMenuItem as="button">Remove from folder</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenuPortal>
        </DropdownMenu>
      </DropdownMenu>,
    );

    expect(screen.queryByText('Remove from folder')).not.toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Options for Ada', hidden: true }),
    );

    expect(await screen.findByRole('menuitem', {
      name: 'Remove from folder',
      hidden: true,
    })).toBeInTheDocument();
  });

  describe('with a submenu', () => {
    const subItems = (onMove = vi.fn(), onDelete = vi.fn()) => (
      <>
        <DropdownMenuItem as="button" icon="pin">Pin</DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger icon="space">Move to</DropdownMenuSubTrigger>
          <DropdownMenuPortal>
            <DropdownMenuSubContent>
              <DropdownMenuItem as="button" icon="space" onSelect={onMove}>
                Work
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem as="button" icon="create-space">
                New folder
              </DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuPortal>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          as="button"
          color="danger"
          icon="trash"
          onSelect={onDelete}
        >
          Delete
        </DropdownMenuItem>
      </>
    );

    test('opens the submenu beside the menu by keyboard', async () => {
      const user = userEvent.setup();
      const onMove = vi.fn();
      renderDropdownMenu({ items: subItems(onMove) });

      screen.getByRole('button').focus();
      await user.keyboard('{Enter}');
      const trigger = screen.getByRole('menuitem', { name: 'Move to' });
      expect(trigger).toHaveAttribute('aria-haspopup', 'menu');

      await user.keyboard('{ArrowDown}{ArrowRight}');
      const submenu = screen.getAllByRole('menu')[1];
      const work = within(submenu).getByRole('menuitem', { name: 'Work' });
      expect(work).toHaveFocus();
      expect(within(submenu).getByRole('separator')).toBeInTheDocument();

      await user.keyboard('{Enter}');
      expect(onMove).toHaveBeenCalledOnce();
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });

    describe('on mobile', () => {
      test('opens as a sheet that lists the submenu in place', async () => {
        vi.mocked(useIsMobile).mockReturnValue(true);
        const user = userEvent.setup();
        renderDropdownMenu({ items: subItems() });

        await user.click(screen.getByRole('button'));

        const sheet = screen.getByRole('dialog', {
          name: 'Quarterly planning notes',
        });
        const group = within(sheet).getByRole('group', { name: 'Move to' });
        expect(within(group).getByRole('button', { name: 'Work' }))
          .toBeInTheDocument();
        expect(within(group).getByRole('button', { name: 'New folder' }))
          .toBeInTheDocument();
        expect(within(group).queryByRole('separator')).not.toBeInTheDocument();
        expect(within(sheet).getAllByRole('separator')).toHaveLength(2);
      });

      test('closes after a row was picked', async () => {
        vi.mocked(useIsMobile).mockReturnValue(true);
        const user = userEvent.setup();
        const onDelete = vi.fn();
        renderDropdownMenu({ items: subItems(vi.fn(), onDelete) });

        await user.click(screen.getByRole('button'));
        await user.click(screen.getByRole('button', { name: 'Delete' }));

        expect(onDelete).toHaveBeenCalledOnce();
        await vi.waitFor(() =>
          expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      });

      test('stays open when the row prevents it', async () => {
        vi.mocked(useIsMobile).mockReturnValue(true);
        const user = userEvent.setup();
        renderDropdownMenu({
          items: (
            <DropdownMenuItem
              as="button"
              onSelect={event => event.preventDefault()}
            >
              Keep open
            </DropdownMenuItem>
          ),
        });

        await user.click(screen.getByRole('button'));
        await user.click(screen.getByRole('button', { name: 'Keep open' }));

        expect(screen.getByRole('dialog')).toBeInTheDocument();
      });
    });
  });
});
