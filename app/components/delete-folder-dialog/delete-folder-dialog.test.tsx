import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import { createRoutesStub } from 'react-router';
import { AuthenticityTokenProvider } from 'remix-utils/csrf/react';
import { LeavingDocumentProvider } from '~/contexts/leaving-document';
import {
  DeleteFolderDialog,
  type DeleteFolderDialogProps,
} from './delete-folder-dialog';

const folderId = '0b7a6c1e-3f0d-4e8a-9b52-6d1f2c3a4b5c';
const filedDocumentId = '5c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f';
const otherDocumentId = '7d2f3e4a-5b6c-4d7e-8f9a-0b1c2d3e4f5a';

function renderDialog(
  count: number,
  props: Partial<DeleteFolderDialogProps> = {},
  initialEntry = `/doc/${otherDocumentId}`,
) {
  const answer = async () => ({
    ok: true,
    id: folderId,
    documentIds: [filedDocumentId],
  });
  const deleteAction = vi.fn(answer);
  const leaveAction = vi.fn(answer);
  const Dialog = () => (
    <AuthenticityTokenProvider token="test-token">
      <LeavingDocumentProvider>
        <DeleteFolderDialog
          folder={{
            id: folderId,
            name: 'Work',
            isShared: false,
            hasInvites: false,
            count,
          }}
          open
          onOpenChange={() => {}}
          {...props}
        />
      </LeavingDocumentProvider>
    </AuthenticityTokenProvider>
  );
  const Stub = createRoutesStub([
    { path: '/', Component: () => <p>Start page</p> },
    { path: '/doc/:id', Component: Dialog },
    { path: '/folders/:id/delete', action: deleteAction },
    { path: '/folders/:id/leave', action: leaveAction },
  ]);

  render(<Stub initialEntries={[initialEntry]} />);

  return { deleteAction, leaveAction };
}

describe('DeleteFolderDialog', () => {
  test.each([
    [0, '“Work” will be deleted. It has no documents.'],
    [
      1,
      '“Work” and its document will be deleted. You can restore the'
      + ' document from Deleted for 30 days, after that it is permanently'
      + ' deleted.',
    ],
    [
      4,
      '“Work” and its 4 documents will be deleted. You can restore them'
      + ' from Deleted for 30 days, after that they are permanently deleted.',
    ],
  ])('tells what happens to %i documents', (count, description) => {
    renderDialog(count);

    expect(screen.getByRole('dialog', { name: 'Delete folder' }))
      .toHaveAccessibleDescription(description);
  });

  test('closes once the sidebar has switched folders', async () => {
    const user = userEvent.setup();
    let switched!: () => void;
    const onDeleted = vi.fn(() => new Promise<void>((resolve) => {
      switched = resolve;
    }));
    const onOpenChange = vi.fn();
    const { deleteAction } = renderDialog(2, { onDeleted, onOpenChange });

    await user.click(screen.getByRole('button', { name: 'Delete folder' }));

    await vi.waitFor(() => expect(onDeleted).toHaveBeenCalledOnce());
    expect(deleteAction).toHaveBeenCalledOnce();
    expect(onOpenChange).not.toHaveBeenCalled();

    switched();

    await vi.waitFor(() =>
      expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  test('opens the start page when the open document was in the folder', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    renderDialog(1, { onOpenChange }, `/doc/${filedDocumentId}`);

    await user.click(screen.getByRole('button', { name: 'Delete folder' }));

    expect(await screen.findByText('Start page')).toBeInTheDocument();
    await vi.waitFor(() =>
      expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  test('leaves a folder others are in too instead of deleting it', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const sharedFolder = {
      id: folderId,
      name: 'Work',
      isShared: true,
      hasInvites: false,
      count: 2,
    };
    const { deleteAction, leaveAction }
      = renderDialog(2, { folder: sharedFolder, onOpenChange });

    expect(screen.getByRole('dialog', { name: 'Delete folder' }))
      .toHaveAccessibleDescription(
        'You will lose access to “Work” and its documents. They stay for'
        + ' everyone else in the folder.',
      );
    await user.click(screen.getByRole('button', { name: 'Delete folder' }));

    await vi.waitFor(() =>
      expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(leaveAction).toHaveBeenCalledOnce();
    expect(deleteAction).not.toHaveBeenCalled();
  });

  test('stays on the open document when it was not in the folder', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    renderDialog(1, { onOpenChange });

    await user.click(screen.getByRole('button', { name: 'Delete folder' }));

    await vi.waitFor(() =>
      expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(screen.queryByText('Start page')).not.toBeInTheDocument();
  });
});
