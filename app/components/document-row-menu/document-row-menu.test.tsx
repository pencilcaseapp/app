import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState, type FC } from 'react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { createRoutesStub } from 'react-router';
import { AuthenticityTokenProvider } from 'remix-utils/csrf/react';
import { LeavingDocumentProvider } from '~/contexts/leaving-document';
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
  Omit<DocumentRowMenuProps, 'document' | 'isPinned'>
> = (props) => {
  const [title, setTitle] = useState('Meeting notes');

  return (
    <>
      <button type="button" onClick={() => setTitle('Untitled')}>
        Rename
      </button>
      <DocumentRowMenu
        {...props}
        document={{ id: documentId, title, shared: false, isOwner: true }}
        isPinned={false}
      />
    </>
  );
};

function renderMenu({ onPinnedChange = vi.fn() } = {}) {
  const onDeleteOpen = vi.fn();
  const onDeleteClosed = vi.fn();
  const Stub = createRoutesStub([
    {
      path: '/doc/:id',
      Component: () => (
        <AuthenticityTokenProvider token="test-token">
          <LeavingDocumentProvider>
            <MenuHarness
              onPinnedChange={onPinnedChange}
              onDeleteOpen={onDeleteOpen}
              onDeleteClosed={onDeleteClosed}
            />
          </LeavingDocumentProvider>
        </AuthenticityTokenProvider>
      ),
    },
    {
      path: '/doc/:id/delete',
      action: async () => ({ ok: true, id: documentId }),
    },
  ]);

  render(<Stub initialEntries={[`/doc/${otherDocumentId}`]} />);

  return { onDeleteOpen, onDeleteClosed };
}

afterEach(() => {
  setViewportWidth(1024);
});

describe('DocumentRowMenu', () => {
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
