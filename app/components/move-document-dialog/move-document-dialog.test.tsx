import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { MoveDocumentDialog } from './move-document-dialog';

const folder = { id: '33333333-3333-3333-3333-333333333333', name: 'Team' };

function renderDialog() {
  const onOpenChange = vi.fn();
  const onConfirmed = vi.fn();

  render(
    <MoveDocumentDialog
      documentTitle="Meeting notes"
      folder={folder}
      open
      onOpenChange={onOpenChange}
      onConfirmed={onConfirmed}
    />,
  );

  return { onOpenChange, onConfirmed };
}

test('says that everyone in the folder will own the document', () => {
  renderDialog();

  expect(screen.getByRole('dialog', { name: 'Move to shared folder' }))
    .toBeInTheDocument();
  expect(screen.getByText(
    'Everyone in “Team” will own “Meeting notes” and can edit, move and'
    + ' delete it.',
  )).toBeInTheDocument();
});

test('confirms the move and closes', async () => {
  const user = userEvent.setup();
  const { onOpenChange, onConfirmed } = renderDialog();

  await user.click(screen.getByRole('button', { name: 'Move' }));

  expect(onConfirmed).toHaveBeenCalledOnce();
  expect(onOpenChange).toHaveBeenCalledWith(false);
});

test('closes without confirming on Cancel', async () => {
  const user = userEvent.setup();
  const { onOpenChange, onConfirmed } = renderDialog();

  await user.click(screen.getByRole('button', { name: 'Cancel' }));

  expect(onConfirmed).not.toHaveBeenCalled();
  expect(onOpenChange.mock.calls[0][0]).toBe(false);
});
