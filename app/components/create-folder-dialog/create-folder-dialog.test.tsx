import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  createRoutesStub,
  data,
  type ActionFunctionArgs,
} from 'react-router';
import { AuthenticityTokenProvider } from 'remix-utils/csrf/react';
import { folderCopies } from '~/constants/document';
import { CreateFolderDialog } from './create-folder-dialog';

const folderId = '0b7a6c1e-3f0d-4e8a-9b52-6d1f2c3a4b5c';

function renderDialog({
  action = async () => ({ ok: true, folder: { id: folderId, name: 'x' } }),
  onCreated = vi.fn(),
  hint,
}: {
  action?: (args: ActionFunctionArgs) => unknown;
  onCreated?: (folder: { id: string; name: string }) => void;
  hint?: string;
} = {}) {
  const Dialog = () => {
    const [open, setOpen] = useState(true);

    return (
      <CreateFolderDialog
        open={open}
        onOpenChange={setOpen}
        onCreated={onCreated}
        hint={hint}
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
    { path: '/folders', action },
  ]);

  return render(<Stub initialEntries={['/']} />);
}

async function submit(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Create folder' }));
}

afterEach(() => {
  vi.clearAllMocks();
});

describe('CreateFolderDialog', () => {
  test('asks for a name instead of sending an empty one', async () => {
    const user = userEvent.setup();
    const action = vi.fn();
    renderDialog({ action });

    await screen.findByRole('dialog', { name: 'New folder' });
    await submit(user);

    expect(await screen.findByText(folderCopies.nameRequired))
      .toBeInTheDocument();
    expect(action).not.toHaveBeenCalled();
  });

  test('creates the folder, reports it and closes', async () => {
    const user = userEvent.setup();
    const onCreated = vi.fn();
    const action = vi.fn(async ({ request }: ActionFunctionArgs) => {
      const formData = await request.formData();

      return {
        ok: true,
        folder: { id: folderId, name: formData.get('name') },
      };
    });
    renderDialog({ action, onCreated });

    await user.type(await screen.findByLabelText('Name'), 'Clients');
    await submit(user);

    await vi.waitFor(() => {
      expect(onCreated)
        .toHaveBeenCalledWith({ id: folderId, name: 'Clients' });
    });
    await vi.waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  test('shows the hint below the name', async () => {
    renderDialog({ hint: 'Folder 1 of 2 on the free plan.' });

    expect(await screen.findByText('Folder 1 of 2 on the free plan.'))
      .toBeInTheDocument();
  });

  test('shows the limit when the server refuses the folder', async () => {
    const user = userEvent.setup();
    const onCreated = vi.fn();
    renderDialog({
      action: async () => data(
        { ok: false, error: folderCopies.limitReached },
        { status: 403 },
      ),
      onCreated,
    });

    await user.type(await screen.findByLabelText('Name'), 'Clients');
    await submit(user);

    expect(await screen.findByRole('alert'))
      .toHaveTextContent(folderCopies.limitReached);
    expect(onCreated).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'New folder' }))
      .toBeInTheDocument();
  });
});
