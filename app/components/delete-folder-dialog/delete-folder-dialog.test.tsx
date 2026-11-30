import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import { createRoutesStub } from 'react-router';
import { AuthenticityTokenProvider } from 'remix-utils/csrf/react';
import {
  DeleteFolderDialog,
  type DeleteFolderDialogProps,
} from './delete-folder-dialog';

const folderId = '0b7a6c1e-3f0d-4e8a-9b52-6d1f2c3a4b5c';

function renderDialog(
  count: number,
  props: Partial<DeleteFolderDialogProps> = {},
) {
  const deleteAction = vi.fn(async () => ({ ok: true, id: folderId }));
  const Stub = createRoutesStub([
    {
      path: '/',
      Component: () => (
        <AuthenticityTokenProvider token="test-token">
          <DeleteFolderDialog
            folder={{ id: folderId, name: 'Work', count }}
            open
            onOpenChange={() => {}}
            {...props}
          />
        </AuthenticityTokenProvider>
      ),
    },
    { path: '/folders/:id/delete', action: deleteAction },
  ]);

  render(<Stub initialEntries={['/']} />);

  return { deleteAction };
}

describe('DeleteFolderDialog', () => {
  test.each([
    [0, '“Work” will be deleted. It has no documents.'],
    [1, '“Work” will be deleted. Its document stays in All Docs.'],
    [4, '“Work” will be deleted. Its 4 documents stay in All Docs.'],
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
});
