import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { createRoutesStub } from 'react-router';
import { AuthenticityTokenProvider } from 'remix-utils/csrf/react';
import { LeavingDocumentProvider } from '~/contexts/leaving-document';
import { setViewportWidth } from '~/utils/testing';
import { DocumentRowMenu } from './document-row-menu';

const documentId = '11111111-1111-1111-1111-111111111111';
const otherDocumentId = '22222222-2222-2222-2222-222222222222';

function renderMenu({ onPinnedChange = vi.fn() } = {}) {
  const onDeleteOpen = vi.fn();
  const onDeleteClosed = vi.fn();
  const Stub = createRoutesStub([
    {
      path: '/doc/:id',
      Component: () => (
        <AuthenticityTokenProvider token="test-token">
          <LeavingDocumentProvider>
            <DocumentRowMenu
              document={{
                id: documentId,
                title: 'Meeting notes',
                shared: false,
                isOwner: true,
              }}
              isPinned={false}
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
  });
});
