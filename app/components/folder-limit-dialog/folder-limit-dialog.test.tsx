import { render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { FREE_FOLDER_LIMIT } from '~/constants/subscription';
import { FolderLimitDialog } from './folder-limit-dialog';

test('explains the limit and links the upgrade to the checkout', () => {
  render(
    <FolderLimitDialog
      checkoutUrl="/doc/123/checkout"
      open
      onOpenChange={vi.fn()}
    />,
  );

  expect(
    screen.getByRole('dialog', { name: 'Upgrade to Pro' }),
  ).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Need more folders?' }))
    .toBeInTheDocument();
  expect(
    screen.getByText(
      `You’ve used all ${FREE_FOLDER_LIMIT} of your free folders, `
      + 'but getting more is easy.',
    ),
  ).toBeInTheDocument();
  expect(screen.getByText(`${FREE_FOLDER_LIMIT} folders`)).toBeInTheDocument();
  expect(
    screen.getByRole('link', { name: 'Upgrade to Pro' }),
  ).toHaveAttribute('href', '/doc/123/checkout');
});

test('renders nothing while closed', () => {
  render(
    <FolderLimitDialog
      checkoutUrl="/doc/123/checkout"
      open={false}
      onOpenChange={vi.fn()}
    />,
  );

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('only explains the limit in the native apps', () => {
  render(<FolderLimitDialog open onOpenChange={vi.fn()} />);

  expect(screen.getByRole('dialog', { name: 'New folder' }))
    .toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Folder limit reached.' }))
    .toBeInTheDocument();
  expect(screen.getByText(
    `You’ve used all ${FREE_FOLDER_LIMIT} of your free folders. `
    + 'Delete one to make room for a new one.',
  )).toBeInTheDocument();
  expect(screen.queryByText('Pencil Case Pro')).not.toBeInTheDocument();
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
});
