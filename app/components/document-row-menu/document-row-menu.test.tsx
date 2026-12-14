import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState, type FC } from 'react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { createRoutesStub } from 'react-router';
import { AuthenticityTokenProvider } from 'remix-utils/csrf/react';
import { documentReportCopies } from '~/constants/document';
import { LeavingDocumentProvider } from '~/contexts/leaving-document';
import { ToastProvider } from '~/ui/toast/toast-provider';
import { setViewportWidth } from '~/utils/testing';
import {
  DocumentRowMenu,
  type DocumentRowMenuProps,
} from './document-row-menu';

const documentId = '11111111-1111-1111-1111-111111111111';
const otherDocumentId = '22222222-2222-2222-2222-222222222222';

// Holds the title like the sidebar does, with a button that changes it
// the way leaving the open document does.
const MenuHarness: FC<
  Omit<DocumentRowMenuProps, 'document' | 'isPinned'> & { isOwner: boolean }
> = ({ isOwner, ...props }) => {
  const [title, setTitle] = useState('Meeting notes');

  return (
    <>
      <button type="button" onClick={() => setTitle('Untitled')}>
        Rename
      </button>
      <DocumentRowMenu
        {...props}
        document={{ id: documentId, title, shared: false, isOwner }}
        isPinned={false}
      />
    </>
  );
};

// The shared folder icon is the only one that scales a path down.
const PEOPLE_MARK = 'svg path[transform]';

const folders = [
  {
    id: '33333333-3333-3333-3333-333333333333',
    name: 'Clients',
    isShared: false,
    hasInvites: false,
  },
  {
    id: '44444444-4444-4444-4444-444444444444',
    name: 'Personal',
    isShared: false,
    hasInvites: false,
  },
];

const sharedFolder = {
  id: '66666666-6666-6666-6666-666666666666',
  name: 'Team',
  isShared: true,
  hasInvites: false,
};

const newFolder = {
  id: '55555555-5555-5555-5555-555555555555',
  name: 'Drafts',
  isShared: false,
  hasInvites: false,
  count: 0,
};

function renderMenu({
  onPinnedChange = vi.fn(),
  isOwner = true,
  folderList = folders,
  folderId = null as string | null,
  isFolderLimitReached = false,
  checkoutUrl = undefined as string | undefined,
  newFolderHint = undefined as string | undefined,
} = {}) {
  const onDeleteOpen = vi.fn();
  const onDeleteClosed = vi.fn();
  const onMove = vi.fn();
  const onMoveToNewFolder = vi.fn();
  const onRemoveFromFolder = vi.fn();
  const Stub = createRoutesStub([
    {
      path: '/doc/:id',
      Component: () => (
        <AuthenticityTokenProvider token="test-token">
          <LeavingDocumentProvider>
            <ToastProvider>
              <MenuHarness
                isOwner={isOwner}
                onPinnedChange={onPinnedChange}
                onDeleteOpen={onDeleteOpen}
                onDeleteClosed={onDeleteClosed}
                folders={folderList}
                folderId={folderId}
                onMove={onMove}
                onMoveToNewFolder={onMoveToNewFolder}
                onRemoveFromFolder={onRemoveFromFolder}
                isFolderLimitReached={isFolderLimitReached}
                checkoutUrl={checkoutUrl}
                newFolderHint={newFolderHint}
              />
            </ToastProvider>
          </LeavingDocumentProvider>
        </AuthenticityTokenProvider>
      ),
    },
    {
      path: '/doc/:id/delete',
      action: async () => ({ ok: true, id: documentId }),
    },
    {
      path: '/folders',
      action: async () => ({ ok: true, folder: newFolder }),
    },
    {
      path: '/doc/:id/report',
      action: async () => ({ ok: true }),
    },
  ]);

  render(<Stub initialEntries={[`/doc/${otherDocumentId}`]} />);

  return {
    onDeleteOpen,
    onDeleteClosed,
    onMove,
    onMoveToNewFolder,
    onRemoveFromFolder,
  };
}

afterEach(() => {
  setViewportWidth(1024);
});

describe('DocumentRowMenu', () => {
  describe('Move to', () => {
    async function openMoveTo() {
      const user = userEvent.setup();
      screen.getByRole('button', { name: 'Item options' }).focus();
      await user.keyboard('{Enter}{ArrowDown}{ArrowRight}');

      return user;
    }

    test('moves the document to the folder picked', async () => {
      const { onMove } = renderMenu();

      const user = await openMoveTo();
      await user.click(await screen.findByRole('menuitem', { name: 'Clients' }));

      expect(onMove).toHaveBeenCalledExactlyOnceWith(folders[0]);
    });

    test('marks the folder the document is in', async () => {
      const { onMove } = renderMenu({ folderId: folders[1].id });

      const user = await openMoveTo();
      const current = await screen.findByRole('menuitem', {
        name: 'Personal Current folder',
      });
      await user.click(current);

      expect(onMove).not.toHaveBeenCalled();
    });

    test('shows the shared icon on a folder others are in', async () => {
      renderMenu({ folderList: [folders[0], sharedFolder] });

      await openMoveTo();
      const shared = await screen.findByRole('menuitem', { name: 'Team' });
      const own = screen.getByRole('menuitem', { name: 'Clients' });

      expect(shared.querySelector(PEOPLE_MARK)).toBeInTheDocument();
      expect(own.querySelector(PEOPLE_MARK)).not.toBeInTheDocument();
    });

    test('takes a document in a folder out of it', async () => {
      const { onRemoveFromFolder } = renderMenu({ folderId: folders[0].id });

      const user = await openMoveTo();
      await user.click(
        await screen.findByRole('menuitem', { name: 'Remove from folder' }),
      );

      expect(onRemoveFromFolder).toHaveBeenCalledOnce();
    });

    test('asks before it moves the document to a shared folder', async () => {
      const { onMove } = renderMenu({ folderList: [sharedFolder] });

      const user = await openMoveTo();
      await user.click(await screen.findByRole('menuitem', { name: 'Team' }));

      const dialog
        = await screen.findByRole('dialog', { name: 'Move to shared folder' });
      expect(within(dialog).getByText(
        'Everyone in “Team” will own “Meeting notes” and can edit, move and'
        + ' delete it.',
      )).toBeInTheDocument();
      expect(onMove).not.toHaveBeenCalled();

      await user.click(within(dialog).getByRole('button', { name: 'Move' }));

      await vi.waitFor(() => {
        expect(onMove).toHaveBeenCalledExactlyOnceWith(sharedFolder);
      });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    test('moves nothing when the shared folder is cancelled', async () => {
      const { onMove } = renderMenu({ folderList: [sharedFolder] });

      const user = await openMoveTo();
      await user.click(await screen.findByRole('menuitem', { name: 'Team' }));
      await user.click(await screen.findByRole('button', { name: 'Cancel' }));

      await vi.waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
      expect(onMove).not.toHaveBeenCalled();
    });

    test('offers a new folder without folders yet', async () => {
      renderMenu({ folderList: [] });

      const user = await openMoveTo();
      expect(await screen.findByText('No folders yet')).toBeInTheDocument();
      expect(screen.queryByRole('menuitem', { name: 'Remove from folder' }))
        .not.toBeInTheDocument();
      await user.click(screen.getByRole('menuitem', { name: 'New folder' }));

      expect(await screen.findByRole('dialog', { name: 'New folder' }))
        .toBeInTheDocument();
    });

    test('moves the document into the folder it creates', async () => {
      const { onMoveToNewFolder } = renderMenu();

      const user = await openMoveTo();
      await user.click(
        await screen.findByRole('menuitem', { name: 'New folder' }),
      );
      await user.type(await screen.findByLabelText('Name'), 'Drafts');
      await user.click(screen.getByRole('button', { name: 'Create folder' }));

      await vi.waitFor(() => {
        expect(onMoveToNewFolder).toHaveBeenCalledExactlyOnceWith(newFolder);
      });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    test('keeps the focus in the new folder name field', async () => {
      renderMenu();

      const user = await openMoveTo();
      await user.click(
        await screen.findByRole('menuitem', { name: 'New folder' }),
      );

      await vi.waitFor(() => {
        expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      });
      expect(screen.getByLabelText('Name')).toHaveFocus();
    });

    test('shows the free plan hint in the new folder dialog', async () => {
      renderMenu({ newFolderHint: 'Folder 2 of 2 on the free plan.' });

      const user = await openMoveTo();
      await user.click(
        await screen.findByRole('menuitem', { name: 'New folder' }),
      );

      expect(await screen.findByText('Folder 2 of 2 on the free plan.'))
        .toBeInTheDocument();
    });

    test('opens the upgrade dialog at the folder limit', async () => {
      const { onMoveToNewFolder } = renderMenu({
        isFolderLimitReached: true,
        checkoutUrl: '/doc/123/checkout',
      });

      const user = await openMoveTo();
      const newFolderItem
        = await screen.findByRole('menuitem', { name: 'New folder Pro' });
      await user.click(newFolderItem);

      expect(await screen.findByRole('dialog', { name: 'Upgrade to Pro' }))
        .toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Need more folders?' }))
        .toBeInTheDocument();
      expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();
      expect(onMoveToNewFolder).not.toHaveBeenCalled();
    });

    test('shows no Pro badge at the limit in the native apps', async () => {
      renderMenu({ isFolderLimitReached: true });

      const user = await openMoveTo();
      await user.click(
        await screen.findByRole('menuitem', { name: 'New folder' }),
      );

      expect(await screen.findByRole('dialog', { name: 'New folder' }))
        .toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Folder limit reached.' }))
        .toBeInTheDocument();
    });

    test('moves nothing when the new folder is cancelled', async () => {
      const { onMoveToNewFolder } = renderMenu();

      const user = await openMoveTo();
      await user.click(
        await screen.findByRole('menuitem', { name: 'New folder' }),
      );
      await user.click(await screen.findByRole('button', { name: 'Cancel' }));

      await vi.waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
      expect(onMoveToNewFolder).not.toHaveBeenCalled();
    });

    test('does not move a document shared with the user', async () => {
      setViewportWidth(390);
      const user = userEvent.setup();
      renderMenu({ isOwner: false });

      await user.click(screen.getByRole('button', { name: 'Item options' }));
      const menu = screen.getByRole('dialog', { name: 'Meeting notes' });

      expect(within(menu).getByRole('button', { name: 'Pin' }))
        .toBeInTheDocument();
      expect(within(menu).queryByRole('group', { name: 'Move to' }))
        .not.toBeInTheDocument();
    });

    test('lists the folders as a section of the sheet on mobile', async () => {
      setViewportWidth(390);
      const user = userEvent.setup();
      const { onMove } = renderMenu();

      await user.click(screen.getByRole('button', { name: 'Item options' }));
      const section = screen.getByRole('group', { name: 'Move to' });
      expect(within(section).getByRole('button', { name: 'New folder' }))
        .toBeInTheDocument();
      await user.click(
        within(section).getByRole('button', { name: 'Personal' }),
      );

      expect(onMove).toHaveBeenCalledExactlyOnceWith(folders[1]);
    });
  });

  describe('Report', () => {
    // The dropdown has no layout in happy-dom, which hides its items, so
    // these open the menu as the sheet.
    test('offers Report on a document shared with the user', async () => {
      setViewportWidth(390);
      const user = userEvent.setup();
      renderMenu({ isOwner: false });

      await user.click(screen.getByRole('button', { name: 'Item options' }));
      const menu = screen.getByRole('dialog', { name: 'Meeting notes' });

      expect(within(menu).getByRole('button', { name: 'Report' }))
        .toBeInTheDocument();
    });

    test('offers no Report on the user\'s own document', async () => {
      setViewportWidth(390);
      const user = userEvent.setup();
      renderMenu();

      await user.click(screen.getByRole('button', { name: 'Item options' }));
      const menu = screen.getByRole('dialog', { name: 'Meeting notes' });

      expect(within(menu).getByRole('button', { name: 'Delete' }))
        .toBeInTheDocument();
      expect(within(menu).queryByRole('button', { name: 'Report' }))
        .not.toBeInTheDocument();
    });
  });

  describe('on mobile', () => {
    test('stacks the delete sheet on the menu sheet', async () => {
      setViewportWidth(390);
      const user = userEvent.setup();
      const { onDeleteOpen } = renderMenu();

      await user.click(screen.getByRole('button', { name: 'Item options' }));
      const menu = screen.getByRole('dialog', { name: 'Meeting notes' });
      await user.click(within(menu).getByRole('button', { name: 'Delete' }));

      expect(onDeleteOpen).toHaveBeenCalledOnce();
      expect(screen.getByRole('dialog', { name: 'Delete document' }))
        .toBeInTheDocument();
      // Still open behind it, though out of reach while it is on top.
      expect(screen.getByRole('dialog', { name: 'Meeting notes', hidden: true }))
        .toBeInTheDocument();
    });

    test('goes back to the menu on Cancel', async () => {
      setViewportWidth(390);
      const user = userEvent.setup();
      const { onDeleteClosed } = renderMenu();

      await user.click(screen.getByRole('button', { name: 'Item options' }));
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      await user.click(screen.getByRole('button', { name: 'Cancel' }));

      await vi.waitFor(() => expect(onDeleteClosed).toHaveBeenCalledOnce());
      expect(screen.queryByRole('dialog', { name: 'Delete document' }))
        .not.toBeInTheDocument();
      expect(screen.getByRole('dialog', { name: 'Meeting notes' }))
        .toBeInTheDocument();
    });

    test('closes both sheets after the delete', async () => {
      setViewportWidth(390);
      const user = userEvent.setup();
      const { onDeleteClosed } = renderMenu();

      await user.click(screen.getByRole('button', { name: 'Item options' }));
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const deleteSheet = screen.getByRole('dialog', {
        name: 'Delete document',
      });
      await user.click(
        within(deleteSheet).getByRole('button', { name: 'Delete' }),
      );

      await vi.waitFor(() => expect(onDeleteClosed).toHaveBeenCalledOnce());
      await vi.waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    test('stacks the report sheet on the menu sheet', async () => {
      setViewportWidth(390);
      const user = userEvent.setup();
      renderMenu({ isOwner: false });

      await user.click(screen.getByRole('button', { name: 'Item options' }));
      await user.click(screen.getByRole('button', { name: 'Report' }));

      expect(await screen.findByRole('dialog', { name: 'Report document' }))
        .toBeInTheDocument();
      expect(screen.getByRole('dialog', { name: 'Meeting notes', hidden: true }))
        .toBeInTheDocument();
    });

    test('closes both sheets after the report', async () => {
      setViewportWidth(390);
      const user = userEvent.setup();
      renderMenu({ isOwner: false });

      await user.click(screen.getByRole('button', { name: 'Item options' }));
      await user.click(screen.getByRole('button', { name: 'Report' }));
      const reportSheet = await screen.findByRole('dialog', {
        name: 'Report document',
      });
      await user.selectOptions(
        within(reportSheet).getByLabelText('Reason'),
        'spam',
      );
      await user.click(
        within(reportSheet).getByRole('button', { name: 'Report' }),
      );

      expect(await screen.findByText(documentReportCopies.sent))
        .toBeInTheDocument();
      await vi.waitFor(() => {
        expect(screen.queryByRole('dialog', { name: 'Report document' }))
          .not.toBeInTheDocument();
        expect(screen.queryByRole('dialog', { name: 'Meeting notes' }))
          .not.toBeInTheDocument();
      });
    });

    test('stacks the new folder sheet on the menu sheet', async () => {
      setViewportWidth(390);
      const user = userEvent.setup();
      renderMenu();

      await user.click(screen.getByRole('button', { name: 'Item options' }));
      await user.click(screen.getByRole('button', { name: 'New folder' }));

      expect(await screen.findByRole('dialog', { name: 'New folder' }))
        .toBeInTheDocument();
      expect(screen.getByRole('dialog', { name: 'Meeting notes', hidden: true }))
        .toBeInTheDocument();
    });

    test('closes both sheets after creating the folder', async () => {
      setViewportWidth(390);
      const user = userEvent.setup();
      const { onMoveToNewFolder } = renderMenu();

      await user.click(screen.getByRole('button', { name: 'Item options' }));
      await user.click(screen.getByRole('button', { name: 'New folder' }));
      await user.type(await screen.findByLabelText('Name'), 'Drafts');
      await user.click(screen.getByRole('button', { name: 'Create folder' }));

      await vi.waitFor(() => {
        expect(onMoveToNewFolder).toHaveBeenCalledExactlyOnceWith(newFolder);
      });
      await vi.waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    test('keeps the title in the copy when the row changes it', async () => {
      setViewportWidth(390);
      const user = userEvent.setup();
      renderMenu();

      await user.click(screen.getByRole('button', { name: 'Item options' }));
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      fireEvent.click(screen.getByRole('button', { name: 'Rename', hidden: true }));

      expect(screen.getByRole('dialog', { name: 'Delete document' }))
        .toHaveTextContent('“Meeting notes” will be moved to Deleted.');
    });
  });
});
