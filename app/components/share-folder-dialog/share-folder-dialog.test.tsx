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
import { LeavingDocumentProvider } from '~/contexts/leaving-document';
import type { FolderPerson } from '~/services/document';
import { ToastProvider } from '~/ui/toast/toast-provider';
import { ShareFolderDialog } from './share-folder-dialog';

const folder = {
  id: '0b7a6c1e-3f0d-4e8a-9b52-6d1f2c3a4b5c',
  name: 'Household',
  isShared: true,
  hasInvites: false,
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

const folderPeople = {
  people,
  shareUrl: `https://app.pencilcase.test/folder/${folder.id}`,
};

function renderDialog({
  open: initiallyOpen = true,
  preload = false,
  showUpgrade = false,
  isNativeApp = false,
  peopleLoader = async () => folderPeople,
  onLeaveOpen,
  onLeft,
  onLeaveClosed,
  leaveAction = async () => ({ ok: true, id: folder.id, documentIds: [] }),
  inviteAction = async () => ({
    ok: true,
    invited: { email: 'new@example.com' },
  }),
  removeAction = async () => ({ ok: true }),
}: {
  open?: boolean;
  preload?: boolean;
  showUpgrade?: boolean;
  isNativeApp?: boolean;
  peopleLoader?: () => Promise<typeof folderPeople>;
  onLeaveOpen?: () => void;
  onLeft?: () => void;
  onLeaveClosed?: () => void;
  leaveAction?: Action;
  inviteAction?: Action;
  removeAction?: Action;
} = {}) {
  const Dialog = () => {
    const [open, setOpen] = useState(initiallyOpen);

    return (
      <ShareFolderDialog
        folder={folder}
        open={open}
        onOpenChange={setOpen}
        showUpgrade={showUpgrade}
        upgradeUrl={isNativeApp ? undefined : '/upgrade'}
        preload={preload}
        onLeaveOpen={onLeaveOpen}
        onLeft={onLeft}
        onLeaveClosed={onLeaveClosed}
      />
    );
  };
  const Stub = createRoutesStub([
    {
      path: '/',
      Component: () => (
        <AuthenticityTokenProvider token="test-token">
          <ToastProvider>
            <LeavingDocumentProvider>
              <Dialog />
            </LeavingDocumentProvider>
          </ToastProvider>
        </AuthenticityTokenProvider>
      ),
    },
    { path: '/folders/:id/people', loader: peopleLoader },
    { path: '/folders/:id/invite', action: inviteAction },
    { path: '/folders/:id/leave', action: leaveAction },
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

  test('opens once the people are loaded, not before', async () => {
    let finishLoading = () => {};
    const peopleLoader = vi.fn(async () => {
      await new Promise<void>((resolve) => {
        finishLoading = resolve;
      });

      return folderPeople;
    });
    renderDialog({ peopleLoader });

    await vi.waitFor(() => expect(peopleLoader).toHaveBeenCalled());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    finishLoading();

    const dialog = await screen.findByRole('dialog', { name: 'Share folder' });
    expect(within(dialog).getByText('Grace Hopper')).toBeInTheDocument();
  });

  test('loads the people ahead while its menu is open', async () => {
    const peopleLoader = vi.fn(async () => folderPeople);
    renderDialog({ open: false, preload: true, peopleLoader });

    await vi.waitFor(() => expect(peopleLoader).toHaveBeenCalledOnce());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('loads nothing while it and its menu are closed', async () => {
    const peopleLoader = vi.fn(async () => folderPeople);
    renderDialog({ open: false, peopleLoader });

    expect(peopleLoader).not.toHaveBeenCalled();
  });

  test('lists the members and the invited addresses', async () => {
    renderDialog();

    expect(await screen.findByText('Grace Hopper')).toBeInTheDocument();
    expect(screen.getByText('Ada Lovelace').closest('li'))
      .toHaveTextContent('Ada Lovelace (You)');
    expect(screen.getByText('Grace Hopper').closest('li'))
      .not.toHaveTextContent('(You)');
    expect(screen.getByText('pending@example.com')).toBeInTheDocument();
    expect(screen.getByText('Invited')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'People with access · 3' }))
      .toBeInTheDocument();
  });

  test('asks on top of itself before whoever looks at it leaves', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onLeaveOpen = vi.fn();
    const leaveAction = vi.fn();
    renderDialog({ onLeaveOpen, leaveAction });

    await user.click(
      await screen.findByRole('button', { name: 'Options for Ada Lovelace' }),
    );
    await user.click(menuItem('Remove access'));

    const confirmation = await screen.findByRole('dialog', {
      name: 'Remove access',
    });
    expect(within(confirmation).getByText(
      /You will lose access to “Household” and its documents/,
    )).toBeInTheDocument();
    expect(onLeaveOpen).toHaveBeenCalledOnce();
    expect(leaveAction).not.toHaveBeenCalled();
    // The share dialog stays behind it.
    expect(screen.getByText('Grace Hopper')).toBeInTheDocument();
  });

  test('goes back to the people when leaving is cancelled', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onLeft = vi.fn();
    renderDialog({ onLeft });

    await user.click(
      await screen.findByRole('button', { name: 'Options for Ada Lovelace' }),
    );
    await user.click(menuItem('Remove access'));
    const confirmation = await screen.findByRole('dialog', {
      name: 'Remove access',
    });
    await user.click(
      within(confirmation).getByRole('button', { name: 'Cancel' }),
    );

    await vi.waitFor(() => expect(confirmation).not.toBeInTheDocument());
    expect(onLeft).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Share folder' }))
      .toBeInTheDocument();
  });

  test('leaves the folder once that is confirmed', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onLeft = vi.fn();
    let submittedUrl: string | null = null;
    renderDialog({
      onLeft,
      leaveAction: async ({ request }) => {
        submittedUrl = new URL(request.url).pathname;
        return { ok: true, id: folder.id, documentIds: [] };
      },
    });

    await user.click(
      await screen.findByRole('button', { name: 'Options for Ada Lovelace' }),
    );
    await user.click(menuItem('Remove access'));
    const confirmation = await screen.findByRole('dialog', {
      name: 'Remove access',
    });
    await user.click(
      within(confirmation).getByRole('button', { name: 'Remove access' }),
    );

    await vi.waitFor(() => expect(onLeft).toHaveBeenCalledOnce());
    expect(submittedUrl).toBe(`/folders/${folder.id}/leave`);
  });

  test('has no menu on the row of the only member', async () => {
    const alone = [people[0], people[2]];
    renderDialog({
      peopleLoader: async () => ({ ...folderPeople, people: alone }),
    });

    await screen.findByText('Ada Lovelace');

    expect(screen.queryByRole('button', { name: 'Options for Ada Lovelace' }))
      .not.toBeInTheDocument();
    expect(screen.getByRole('button', {
      name: 'Options for pending@example.com',
    })).toBeInTheDocument();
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

  test('puts the offer below the people, like the share panel', async () => {
    renderDialog({ showUpgrade: true });

    const lastPerson = await screen.findByText('pending@example.com');
    const offer = screen.getByRole('link', { name: /Share folders by email/ });

    expect(lastPerson.compareDocumentPosition(offer))
      .toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  test('offers nothing in the native apps on the free plan', async () => {
    renderDialog({ showUpgrade: true, isNativeApp: true });

    await screen.findByText('Grace Hopper');

    expect(screen.queryByRole('link', { name: /Share folders by email/ }))
      .not.toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Email address' }))
      .not.toBeInTheDocument();
  });

  test('asks before a member is taken out', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const removeAction = vi.fn(async () => ({ ok: true }));
    renderDialog({ removeAction });

    await user.click(
      await screen.findByRole('button', { name: 'Options for Grace Hopper' }),
    );
    await user.click(menuItem('Remove access'));

    const confirmation = await screen.findByRole('dialog', {
      name: 'Remove access',
    });
    expect(within(confirmation).getByText(
      /Grace Hopper will lose access to “Household” and its documents/,
    )).toBeInTheDocument();
    expect(removeAction).not.toHaveBeenCalled();
  });

  test('keeps the member when the removal is cancelled', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const removeAction = vi.fn(async () => ({ ok: true }));
    renderDialog({ removeAction });

    await user.click(
      await screen.findByRole('button', { name: 'Options for Grace Hopper' }),
    );
    await user.click(menuItem('Remove access'));
    const confirmation = await screen.findByRole('dialog', {
      name: 'Remove access',
    });
    await user.click(
      within(confirmation).getByRole('button', { name: 'Cancel' }),
    );

    await vi.waitFor(() => expect(confirmation).not.toBeInTheDocument());
    expect(removeAction).not.toHaveBeenCalled();
    expect(screen.getByText('Grace Hopper')).toBeInTheDocument();
  });

  test('lets a member on the free plan take somebody out', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    let submittedUrl: string | null = null;
    renderDialog({
      showUpgrade: true,
      removeAction: async ({ request }) => {
        submittedUrl = new URL(request.url).pathname;
        return { ok: true };
      },
    });

    await user.click(
      await screen.findByRole('button', { name: 'Options for Grace Hopper' }),
    );
    await user.click(menuItem('Remove access'));
    const confirmation = await screen.findByRole('dialog', {
      name: 'Remove access',
    });
    await user.click(within(confirmation).getByRole('button', {
      name: 'Remove access',
    }));

    await vi.waitFor(() => expect(submittedUrl).toBe(
      `/folders/${folder.id}/people/${people[1].id}/remove`,
    ));
    await vi.waitFor(() => expect(confirmation).not.toBeInTheDocument());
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
    await user.click(menuItem('Remove access'));

    await vi.waitFor(() => expect(submittedUrl).toBe(
      `/folders/${folder.id}/people/${people[2].id}/remove`,
    ));
  });

  test('reports the leave confirmation closed when it closes', async () => {
    const user = userEvent.setup();
    const onLeaveClosed = vi.fn();
    renderDialog({ onLeaveClosed });

    await screen.findByText('Grace Hopper');
    await user.keyboard('{Escape}');

    await vi.waitFor(() => expect(onLeaveClosed).toHaveBeenCalled());
  });

  test('closes with the close button', async () => {
    renderDialog();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Close' }),
    );

    await vi.waitFor(() => expect(
      screen.queryByRole('heading', { name: 'Share folder' }),
    ).not.toBeInTheDocument());
  });

  test('hands on the link of the folder', async () => {
    renderDialog();

    await screen.findByText('Grace Hopper');

    expect(screen.getByRole('button', { name: 'Copy link' })).toBeEnabled();
  });
});
