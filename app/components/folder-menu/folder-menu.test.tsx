import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { createRoutesStub } from 'react-router';
import { AuthenticityTokenProvider } from 'remix-utils/csrf/react';
import { LeavingDocumentProvider } from '~/contexts/leaving-document';
import type { FolderPerson } from '~/services/document';
import { ToastProvider } from '~/ui/toast/toast-provider';
import { setViewportWidth } from '~/utils/testing';
import { FolderMenu, type FolderMenuProps } from './folder-menu';

const folder = {
  id: '0b7a6c1e-3f0d-4e8a-9b52-6d1f2c3a4b5c',
  name: 'Work',
  isShared: false,
  hasInvites: false,
  count: 3,
};

const peopleLoader = vi.fn(async (): Promise<{
  people: FolderPerson[];
  shareUrl: string;
}> => ({ people: [], shareUrl: 'https://example.com' }));

function renderMenu(props: Partial<FolderMenuProps> = {}) {
  const Stub = createRoutesStub([
    {
      path: '/',
      Component: () => (
        <AuthenticityTokenProvider token="test-token">
          <ToastProvider>
            <LeavingDocumentProvider>
              <FolderMenu folder={folder} {...props} />
            </LeavingDocumentProvider>
          </ToastProvider>
        </AuthenticityTokenProvider>
      ),
    },
    {
      path: '/folders/:id/rename',
      action: async () => ({ ok: true, folder }),
    },
    { path: '/folders/:id/people', loader: peopleLoader },
    {
      path: '/folders/:id/leave',
      action: async () => ({ ok: true, id: folder.id, documentIds: [] }),
    },
    {
      path: '/folders/:id/delete',
      action: async () => ({ ok: true, id: folder.id, documentIds: [] }),
    },
  ]);

  render(<Stub initialEntries={['/']} />);
}

afterEach(() => {
  peopleLoader.mockReset();
  peopleLoader.mockResolvedValue({
    people: [],
    shareUrl: 'https://example.com',
  });
  setViewportWidth(1024);
});

describe('FolderMenu', () => {
  test('opens the rename dialog with the folder\'s name', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    renderMenu();

    await user.click(screen.getByRole('button', { name: 'Options for Work' }));
    // Radix hides the dropdown it cannot position, which happy-dom cannot,
    // and a hidden item has no accessible name.
    await user.click(screen.getByText('Rename'));

    expect(await screen.findByRole('dialog', { name: 'Rename folder' }))
      .toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveValue('Work');
  });

  test('opens the share dialog of the folder', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    renderMenu();

    await user.click(screen.getByRole('button', { name: 'Options for Work' }));
    await user.click(screen.getByText('Share'));

    const dialog = await screen.findByRole('dialog', { name: 'Share folder' });
    expect(within(dialog).getByText('Work')).toBeInTheDocument();
  });

  test('loads the people of the folder when the menu opens', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    renderMenu();

    expect(peopleLoader).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Options for Work' }));

    await vi.waitFor(() => expect(peopleLoader).toHaveBeenCalledOnce());
  });

  test('closes everything once the folder is left from the share dialog', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onDeleteOpen = vi.fn();
    const onDeleted = vi.fn();
    const onDeleteClosed = vi.fn();
    peopleLoader.mockResolvedValue({
      people: [
        {
          id: '11111111-1111-4111-8111-111111111111',
          name: 'Ada Lovelace',
          email: 'ada@example.com',
          pending: false,
          isSelf: true,
        },
        {
          id: '22222222-2222-4222-8222-222222222222',
          name: 'Grace Hopper',
          email: 'grace@example.com',
          pending: false,
          isSelf: false,
        },
      ],
      shareUrl: 'https://example.com',
    });
    renderMenu({
      folder: { ...folder, isShared: true },
      onDeleteOpen,
      onDeleted,
      onDeleteClosed,
    });

    await user.click(screen.getByRole('button', { name: 'Options for Work' }));
    await user.click(screen.getByText('Share'));
    await user.click(
      await screen.findByRole('button', { name: 'Options for Ada Lovelace' }),
    );
    await user.click(screen.getByText('Remove access'));
    const confirmation = await screen.findByRole('dialog', {
      name: 'Remove access',
    });
    expect(onDeleteOpen).toHaveBeenCalledOnce();
    await user.click(
      within(confirmation).getByRole('button', { name: 'Remove access' }),
    );

    await vi.waitFor(() => expect(onDeleteClosed).toHaveBeenCalled());
    expect(onDeleted).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('marks Share as part of the paid plan where it is offered', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    renderMenu({ showUpgrade: true, upgradeUrl: '/upgrade' });

    await user.click(screen.getByRole('button', { name: 'Options for Work' }));

    expect(screen.getByText('Pro')).toBeInTheDocument();
  });

  test('has no Pro badge in the native apps, which sell nothing', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    renderMenu({ showUpgrade: true });

    await user.click(screen.getByRole('button', { name: 'Options for Work' }));

    expect(screen.getByText('Share')).toBeInTheDocument();
    expect(screen.queryByText('Pro')).not.toBeInTheDocument();
  });

  test('asks before deleting the folder', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    renderMenu();

    await user.click(screen.getByRole('button', { name: 'Options for Work' }));
    await user.click(screen.getByText('Delete folder'));

    const dialog = await screen.findByRole('dialog', { name: 'Delete folder' });
    expect(dialog).toHaveAccessibleDescription(
      '“Work” and its 3 documents will be deleted. You can restore them'
      + ' from Deleted for 30 days, after that they are permanently deleted.',
    );
  });

  test('calls leaving a folder others are in deleting it too', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    renderMenu({ folder: { ...folder, isShared: true } });

    await user.click(screen.getByRole('button', { name: 'Options for Work' }));
    expect(screen.queryByText('Leave folder')).not.toBeInTheDocument();
    await user.click(screen.getByText('Delete folder'));

    expect(await screen.findByRole('dialog', { name: 'Delete folder' }))
      .toHaveAccessibleDescription(
        'You will lose access to “Work” and its documents. They stay for'
        + ' everyone else in the folder.',
      );
  });

  test('reports the deletion before the dialog closes', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onDeleted = vi.fn();
    const onDeleteClosed = vi.fn();
    renderMenu({ onDeleted, onDeleteClosed });

    await user.click(screen.getByRole('button', { name: 'Options for Work' }));
    await user.click(screen.getByText('Delete folder'));
    const dialog = await screen.findByRole('dialog', { name: 'Delete folder' });
    await user.click(
      within(dialog).getByRole('button', { name: 'Delete folder' }),
    );

    await vi.waitFor(() => expect(onDeleteClosed).toHaveBeenCalled());
    expect(onDeleted).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  describe('on mobile', () => {
    test('stacks the rename sheet on the menu sheet', async () => {
      setViewportWidth(390);
      const user = userEvent.setup();
      renderMenu();

      await user.click(
        screen.getByRole('button', { name: 'Options for Work' }),
      );
      const menu = screen.getByRole('dialog', { name: 'Work' });
      await user.click(within(menu).getByRole('button', { name: 'Rename' }));

      expect(screen.getByRole('dialog', { name: 'Rename folder' }))
        .toBeInTheDocument();
      expect(screen.getByRole('dialog', { name: 'Work', hidden: true }))
        .toBeInTheDocument();
    });

    test('stacks the share sheet on the menu sheet', async () => {
      setViewportWidth(390);
      const user = userEvent.setup();
      renderMenu();

      await user.click(
        screen.getByRole('button', { name: 'Options for Work' }),
      );
      const menu = screen.getByRole('dialog', { name: 'Work' });
      await user.click(within(menu).getByRole('button', { name: 'Share' }));

      const sheet = await screen.findByRole('dialog', {
        name: 'Share folder',
      });
      expect(within(sheet).getByRole('button', { name: 'Close' }))
        .toBeInTheDocument();
      expect(screen.getByRole('dialog', { name: 'Work', hidden: true }))
        .toBeInTheDocument();
    });

    test('goes back to the menu on Cancel', async () => {
      setViewportWidth(390);
      const user = userEvent.setup();
      renderMenu();

      await user.click(
        screen.getByRole('button', { name: 'Options for Work' }),
      );
      await user.click(screen.getByRole('button', { name: 'Rename' }));
      await user.click(screen.getByRole('button', { name: 'Cancel' }));

      await vi.waitFor(() => expect(
        screen.queryByRole('dialog', { name: 'Rename folder' }),
      ).not.toBeInTheDocument());
      expect(screen.getByRole('dialog', { name: 'Work' })).toBeInTheDocument();
    });

    test('closes both sheets after the rename', async () => {
      setViewportWidth(390);
      const user = userEvent.setup();
      renderMenu();

      await user.click(
        screen.getByRole('button', { name: 'Options for Work' }),
      );
      await user.click(screen.getByRole('button', { name: 'Rename' }));
      const sheet = screen.getByRole('dialog', { name: 'Rename folder' });
      await user.click(within(sheet).getByRole('button', { name: 'Rename' }));

      await vi.waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    test('stacks the delete sheet on the menu sheet', async () => {
      setViewportWidth(390);
      const user = userEvent.setup();
      renderMenu();

      await user.click(
        screen.getByRole('button', { name: 'Options for Work' }),
      );
      const menu = screen.getByRole('dialog', { name: 'Work' });
      await user.click(
        within(menu).getByRole('button', { name: 'Delete folder' }),
      );

      expect(screen.getByRole('dialog', { name: 'Delete folder' }))
        .toBeInTheDocument();
      expect(screen.getByRole('dialog', { name: 'Work', hidden: true }))
        .toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Cancel' }));

      await vi.waitFor(() => expect(
        screen.queryByRole('dialog', { name: 'Delete folder' }),
      ).not.toBeInTheDocument());
      expect(screen.getByRole('dialog', { name: 'Work' })).toBeInTheDocument();
    });

    test('closes both sheets after the deletion', async () => {
      setViewportWidth(390);
      const user = userEvent.setup();
      renderMenu();

      await user.click(
        screen.getByRole('button', { name: 'Options for Work' }),
      );
      await user.click(screen.getByRole('button', { name: 'Delete folder' }));
      const sheet = screen.getByRole('dialog', { name: 'Delete folder' });
      await user.click(
        within(sheet).getByRole('button', { name: 'Delete folder' }),
      );

      await vi.waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });
  });
});
