import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { createRoutesStub, type ActionFunctionArgs } from 'react-router';
import { AuthenticityTokenProvider } from 'remix-utils/csrf/react';
import { folderCopies } from '~/constants/document';
import { CreateFolderDialog } from './create-folder-dialog';

const folderId = '0b7a6c1e-3f0d-4e8a-9b52-6d1f2c3a4b5c';

function renderDialog({
  action = async () => ({ ok: true, folder: { id: folderId, name: 'x' } }),
  onCreated = vi.fn(),
}: {
  action?: (args: ActionFunctionArgs) => unknown;
  onCreated?: (id: string) => void;
} = {}) {
  const Dialog = () => {
    const [open, setOpen] = useState(true);

    return (
      <CreateFolderDialog
        open={open}
        onOpenChange={setOpen}
        folderNames={['Work']}
        onCreated={onCreated}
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

  test('refuses a name the user already has', async () => {
    const user = userEvent.setup();
    const action = vi.fn();
    renderDialog({ action });

    await user.type(await screen.findByLabelText('Name'), 'work');
    await submit(user);

    expect(await screen.findByText(folderCopies.nameTaken))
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
      expect(onCreated).toHaveBeenCalledWith(folderId);
    });
    await vi.waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  test('stays open and says so when the server refuses the name', async () => {
    const user = userEvent.setup();
    renderDialog({
      action: async () => ({ ok: false, error: folderCopies.nameTaken }),
    });

    await user.type(await screen.findByLabelText('Name'), 'Clients');
    await submit(user);

    expect(await screen.findByRole('alert'))
      .toHaveTextContent(folderCopies.nameTaken);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
