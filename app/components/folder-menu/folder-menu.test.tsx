import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { createRoutesStub } from 'react-router';
import { AuthenticityTokenProvider } from 'remix-utils/csrf/react';
import { setViewportWidth } from '~/utils/testing';
import { FolderMenu } from './folder-menu';

const folder = { id: '0b7a6c1e-3f0d-4e8a-9b52-6d1f2c3a4b5c', name: 'Work', count: 0 };

function renderMenu() {
  const Stub = createRoutesStub([
    {
      path: '/',
      Component: () => (
        <AuthenticityTokenProvider token="test-token">
          <FolderMenu folder={folder} />
        </AuthenticityTokenProvider>
      ),
    },
    {
      path: '/folders/:id/rename',
      action: async () => ({ ok: true, folder }),
    },
  ]);

  render(<Stub initialEntries={['/']} />);
}

afterEach(() => {
  setViewportWidth(1024);
});

describe('FolderMenu', () => {
  test('opens the rename dialog with the folder\'s name', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    renderMenu();

    await user.click(screen.getByRole('button', { name: 'Options for Work' }));
    // Radix hides the dropdown it cannot position, which happy-dom cannot,
    // and a hidden item has no accessible name.
    await user.click(screen.getByText('Rename'));

    expect(await screen.findByRole('dialog', { name: 'Rename folder' }))
      .toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveValue('Work');
  });

  describe('on mobile', () => {
    test('stacks the rename sheet on the menu sheet', async () => {
      setViewportWidth(390);
      const user = userEvent.setup();
      renderMenu();

      await user.click(
        screen.getByRole('button', { name: 'Options for Work' }),
      );
      const menu = screen.getByRole('dialog', { name: 'Work' });
      await user.click(within(menu).getByRole('button', { name: 'Rename' }));

      expect(screen.getByRole('dialog', { name: 'Rename folder' }))
        .toBeInTheDocument();
      expect(screen.getByRole('dialog', { name: 'Work', hidden: true }))
        .toBeInTheDocument();
    });

    test('goes back to the menu on Cancel', async () => {
      setViewportWidth(390);
      const user = userEvent.setup();
      renderMenu();

      await user.click(
        screen.getByRole('button', { name: 'Options for Work' }),
      );
      await user.click(screen.getByRole('button', { name: 'Rename' }));
      await user.click(screen.getByRole('button', { name: 'Cancel' }));

      await vi.waitFor(() => expect(
        screen.queryByRole('dialog', { name: 'Rename folder' }),
      ).not.toBeInTheDocument());
      expect(screen.getByRole('dialog', { name: 'Work' })).toBeInTheDocument();
    });

    test('closes both sheets after the rename', async () => {
      setViewportWidth(390);
      const user = userEvent.setup();
      renderMenu();

      await user.click(
        screen.getByRole('button', { name: 'Options for Work' }),
      );
      await user.click(screen.getByRole('button', { name: 'Rename' }));
      const sheet = screen.getByRole('dialog', { name: 'Rename folder' });
      await user.click(within(sheet).getByRole('button', { name: 'Rename' }));

      await vi.waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });
  });
});
