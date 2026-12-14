import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { createRoutesStub, type ActionFunctionArgs } from 'react-router';
import { AuthenticityTokenProvider } from 'remix-utils/csrf/react';
import { folderCopies } from '~/constants/document';
import { RenameFolderDialog } from './rename-folder-dialog';

const folder = {
  id: '0b7a6c1e-3f0d-4e8a-9b52-6d1f2c3a4b5c',
  name: 'Work',
  isShared: false,
  hasInvites: false,
  count: 0,
};

function renderDialog({
  action = async () => ({ ok: true, folder }),
  onRenamed = vi.fn(),
}: {
  action?: (args: ActionFunctionArgs) => unknown;
  onRenamed?: () => void;
} = {}) {
  const Dialog = () => {
    const [open, setOpen] = useState(true);

    return (
      <RenameFolderDialog
        folder={folder}
        open={open}
        onOpenChange={setOpen}
        onRenamed={onRenamed}
      />
    );
  };
  const Stub = createRoutesStub([
    {
      path: '/',
      Component: () => (
        <AuthenticityTokenProvider token="test-token">
          <Dialog />
        </AuthenticityTokenProvider>
      ),
    },
    { path: '/folders/:id/rename', action },
  ]);

  return render(<Stub initialEntries={['/']} />);
}

afterEach(() => {
  vi.clearAllMocks();
});

describe('RenameFolderDialog', () => {
  test('starts with the folder\'s name', async () => {
    renderDialog();

    await screen.findByRole('dialog', { name: 'Rename folder' });

    expect(screen.getByLabelText('Name')).toHaveValue('Work');
  });

  test('asks for a name instead of sending an empty one', async () => {
    const user = userEvent.setup();
    const action = vi.fn();
    renderDialog({ action });

    await user.clear(await screen.findByLabelText('Name'));
    await user.click(screen.getByRole('button', { name: 'Rename' }));

    expect(await screen.findByText(folderCopies.nameRequired))
      .toBeInTheDocument();
    expect(action).not.toHaveBeenCalled();
  });

  test('renames the folder, reports it and closes', async () => {
    const user = userEvent.setup();
    const onRenamed = vi.fn();
    const action = vi.fn(async ({ request, params }: ActionFunctionArgs) => {
      const formData = await request.formData();

      return {
        ok: true,
        folder: { id: params.id, name: formData.get('name') },
      };
    });
    renderDialog({ action, onRenamed });

    const field = await screen.findByLabelText('Name');
    await user.clear(field);
    await user.type(field, 'Clients');
    await user.click(screen.getByRole('button', { name: 'Rename' }));

    await vi.waitFor(() => expect(onRenamed).toHaveBeenCalledOnce());
    expect(action).toHaveBeenCalledOnce();
    expect(await action.mock.results[0].value).toStrictEqual({
      ok: true,
      folder: { id: folder.id, name: 'Clients' },
    });
    await vi.waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
});
