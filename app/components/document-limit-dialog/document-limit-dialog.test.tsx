import { render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { FREE_DOCUMENT_LIMIT } from '~/constants/subscription';
import { DocumentLimitDialog } from './document-limit-dialog';

test('explains the limit and links the upgrade to the checkout', () => {
  render(
    <DocumentLimitDialog
      checkoutUrl="/doc/123/checkout"
      open
      onOpenChange={vi.fn()}
    />,
  );

  expect(
    screen.getByRole('dialog', { name: 'Upgrade to Pro' }),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      `You’ve used all ${FREE_DOCUMENT_LIMIT} of your free docs, `
      + 'but getting more is easy.',
    ),
  ).toBeInTheDocument();
  expect(
    screen.getByRole('link', { name: 'Upgrade to Pro' }),
  ).toHaveAttribute('href', '/doc/123/checkout');
});

test('renders nothing while closed', () => {
  render(
    <DocumentLimitDialog
      checkoutUrl="/doc/123/checkout"
      open={false}
      onOpenChange={vi.fn()}
    />,
  );

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('only explains the limit in the native apps', () => {
  render(<DocumentLimitDialog open onOpenChange={vi.fn()} />);

  expect(screen.getByRole('dialog', { name: 'Create Doc' }))
    .toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Doc limit reached.' }))
    .toBeInTheDocument();
  expect(screen.getByText(
    `You’ve used all ${FREE_DOCUMENT_LIMIT} of your free docs. `
    + 'Delete one to make room for a new one.',
  )).toBeInTheDocument();
  expect(screen.queryByText('Pencil Case Pro')).not.toBeInTheDocument();
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
});

test('says that a shared folder needs somebody on Pro', () => {
  render(
    <DocumentLimitDialog
      checkoutUrl="/doc/123/checkout"
      reason="sharedFolder"
      open
      onOpenChange={vi.fn()}
    />,
  );

  expect(screen.getByRole('heading', { name: 'This folder needs Pro.' }))
    .toBeInTheDocument();
  expect(screen.getByText(
    'A shared folder takes new docs as long as one of its members is on '
    + 'Pro. Right now nobody is.',
  )).toBeInTheDocument();
  expect(
    screen.getByRole('link', { name: 'Upgrade to Pro' }),
  ).toHaveAttribute('href', '/doc/123/checkout');
});

test('offers nothing for a shared folder in the native apps', () => {
  render(
    <DocumentLimitDialog reason="sharedFolder" open onOpenChange={vi.fn()} />,
  );

  expect(
    screen.getByRole('heading', { name: 'No new docs in this folder.' }),
  ).toBeInTheDocument();
  expect(screen.getByText(
    'A shared folder takes new docs as long as one of its members is on '
    + 'Pro. You can still read, edit and delete the docs in it.',
  )).toBeInTheDocument();
  expect(screen.queryByText('Pencil Case Pro')).not.toBeInTheDocument();
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
});
