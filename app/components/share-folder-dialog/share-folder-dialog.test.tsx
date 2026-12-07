import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, test, vi } from 'vitest';
import {
  createRoutesStub,
  data,
  type ActionFunctionArgs,
} from 'react-router';
import { AuthenticityTokenProvider } from 'remix-utils/csrf/react';
import { documentInviteCopies, folderCopies } from '~/constants/document';
import type { FolderPerson } from '~/services/document';
import { ToastProvider } from '~/ui/toast/toast-provider';
import { ShareFolderDialog } from './share-folder-dialog';

const folder = {
  id: '0b7a6c1e-3f0d-4e8a-9b52-6d1f2c3a4b5c',
  name: 'Household',
  isShared: true,
  count: 3,
};

const people: FolderPerson[] = [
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
  {
    id: '33333333-3333-4333-8333-333333333333',
    name: null,
    email: 'pending@example.com',
    pending: true,
    isSelf: false,
  },
];

type Action = (args: ActionFunctionArgs) => unknown;

function renderDialog({
  showUpgrade = false,
  isNativeApp = false,
  inviteAction = async () => ({
    ok: true,
    invited: { email: 'new@example.com' },
  }),
  removeAction = async () => ({ ok: true }),
}: {
  showUpgrade?: boolean;
  isNativeApp?: boolean;
  inviteAction?: Action;
  removeAction?: Action;
} = {}) {
  const Dialog = () => {
    const [open, setOpen] = useState(true);

    return (
      <ShareFolderDialog
        folder={folder}
        open={open}
        onOpenChange={setOpen}
        showUpgrade={showUpgrade}
        upgradeUrl={isNativeApp ? undefined : '/upgrade'}
      />
    );
  };
  const Stub = createRoutesStub([
    {
      path: '/',
      Component: () => (
        <AuthenticityTokenProvider token="test-token">
          <ToastProvider>
            <Dialog />
          </ToastProvider>
        </AuthenticityTokenProvider>
      ),
    },
    {
      path: '/folders/:id/people',
      loader: async () => ({
        people,
        shareUrl: `https://app.pencilcase.test/folder/${folder.id}`,
      }),
    },
    { path: '/folders/:id/invite', action: inviteAction },
    { path: '/folders/:id/people/:personId/remove', action: removeAction },
    { path: '/upgrade', Component: () => <p>Subscription settings</p> },
  ]);

  return render(<Stub initialEntries={['/']} />);
}

function menuItem(name: string) {
  const item = screen.getAllByRole('menuitem', { hidden: true })
    .find(element => element.textContent === name);

  if (!item) {
    throw new Error(`No menu item "${name}"`);
  }

  return item;
}

describe('ShareFolderDialog', () => {
  test('names the folder and what an invite means', async () => {
    renderDialog();

    const dialog = await screen.findByRole('dialog', { name: 'Share folder' });

    expect(within(dialog).getByText('Household')).toBeInTheDocument();
    expect(within(dialog).getByText(/can edit, share and delete/))
      .toBeInTheDocument();
  });

  test('lists the members and the invited addresses', async () => {
    renderDialog();

    expect(await screen.findByText('Grace Hopper')).toBeInTheDocument();
    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();
    expect(screen.getByText('pending@example.com')).toBeInTheDocument();
    expect(screen.getByText('Invited')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'People with access · 3' }))
      .toBeInTheDocument();
  });

  test('has no menu on the row of whoever looks at it', async () => {
    renderDialog();

    await screen.findByText('Grace Hopper');

    expect(screen.getByRole('button', { name: 'Options for Grace Hopper' }))
      .toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Options for Ada Lovelace' }))
      .not.toBeInTheDocument();
  });

  test('invites an address and clears the field', async () => {
    const user = userEvent.setup();
    let submitted: Record<string, unknown> | undefined;
    renderDialog({
      inviteAction: async ({ request }) => {
        submitted = Object.fromEntries(await request.formData());
        return { ok: true, invited: { email: 'new@example.com' } };
      },
    });

    const field = await screen.findByRole('textbox', { name: 'Email address' });
    await user.type(field, 'new@example.com');
    await user.click(screen.getByRole('button', { name: 'Invite' }));

    await vi.waitFor(() => expect(submitted).toMatchObject({
      email: 'new@example.com',
    }));
    await vi.waitFor(() => expect(field).toHaveValue(''));
    expect(await screen.findByText('Invite sent to new@example.com'))
      .toBeInTheDocument();
  });

  test('asks for a valid address instead of sending it', async () => {
    const user = userEvent.setup();
    const inviteAction = vi.fn();
    renderDialog({ inviteAction });

    await user.type(
      await screen.findByRole('textbox', { name: 'Email address' }),
      'nope',
    );
    await user.click(screen.getByRole('button', { name: 'Invite' }));

    expect(await screen.findByText(documentInviteCopies.invalidEmail))
      .toBeInTheDocument();
    expect(inviteAction).not.toHaveBeenCalled();
  });

  test('shows why no invite went out', async () => {
    const user = userEvent.setup();
    renderDialog({
      inviteAction: async () => data(
        { ok: false, error: folderCopies.alreadyInvited },
        { status: 400 },
      ),
    });

    await user.type(
      await screen.findByRole('textbox', { name: 'Email address' }),
      'grace@example.com',
    );
    await user.click(screen.getByRole('button', { name: 'Invite' }));

    expect(await screen.findByRole('alert'))
      .toHaveTextContent(folderCopies.alreadyInvited);
  });

  test('offers the paid plan in place of the invite form', async () => {
    renderDialog({ showUpgrade: true });

    await screen.findByText('Grace Hopper');

    expect(screen.getByRole('link', { name: /Share folders by email/ }))
      .toHaveAttribute('href', '/upgrade');
    expect(screen.queryByRole('textbox', { name: 'Email address' }))
      .not.toBeInTheDocument();
  });

  test('offers nothing in the native apps on the free plan', async () => {
    renderDialog({ showUpgrade: true, isNativeApp: true });

    await screen.findByText('Grace Hopper');

    expect(screen.queryByRole('link', { name: /Share folders by email/ }))
      .not.toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Email address' }))
      .not.toBeInTheDocument();
  });

  test('lets a member on the free plan take somebody out', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    let submittedUrl: string | null = null;
    renderDialog({
      showUpgrade: true,
      removeAction: async ({ request }) => {
        submittedUrl = new URL(request.url).pathname;
        return new Promise(() => {});
      },
    });

    await user.click(
      await screen.findByRole('button', { name: 'Options for Grace Hopper' }),
    );
    await user.click(menuItem('Remove from folder'));

    await vi.waitFor(() => expect(submittedUrl).toBe(
      `/folders/${folder.id}/people/${people[1].id}/remove`,
    ));
    // The row is gone while the removal is on its way.
    expect(screen.queryByText('Grace Hopper')).not.toBeInTheDocument();
  });

  test('takes back an invite nobody accepted yet', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    let submittedUrl: string | null = null;
    renderDialog({
      removeAction: async ({ request }) => {
        submittedUrl = new URL(request.url).pathname;
        return new Promise(() => {});
      },
    });

    await user.click(await screen.findByRole('button', {
      name: 'Options for pending@example.com',
    }));
    await user.click(menuItem('Remove invite'));

    await vi.waitFor(() => expect(submittedUrl).toBe(
      `/folders/${folder.id}/people/${people[2].id}/remove`,
    ));
  });

  test('closes by a click outside as a dialog, without a button', async () => {
    renderDialog();

    await screen.findByText('Grace Hopper');

    expect(screen.queryByRole('button', { name: 'Close' }))
      .not.toBeInTheDocument();
  });

  test('hands on the link of the folder once it is loaded', async () => {
    renderDialog();

    await screen.findByText('Grace Hopper');

    expect(screen.getByRole('button', { name: 'Copy link' })).toBeEnabled();
  });
});
