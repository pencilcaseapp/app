import type { FC } from 'react';
import { Button } from '~/ui/button/button';
import {
  ResponsiveDialog,
  ResponsiveDialogClose,
  ResponsiveDialogDescription,
  ResponsiveDialogTitle,
} from '~/ui/responsive-dialog/responsive-dialog';
import { ResponsiveDialogContent } from '~/ui/responsive-dialog/responsive-dialog-content';
import { ResponsiveDialogContentInner } from '~/ui/responsive-dialog/responsive-dialog-content-inner';
import { SIDEBAR_DRAWER_MAX_HEIGHT } from '~/ui/sidebar/sidebar';
import { Typography } from '~/ui/typography/typography';

export interface MoveDocumentDialogProps {
  documentTitle: string;
  /**
   * The shared folder the document would move to. Keep it set while the
   * dialog animates out, so the name does not vanish from the copy
   * mid-close.
   */
  folder: { id: string; name: string } | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Move was chosen, right before the dialog closes. */
  onConfirmed: () => void;
  /** The dialog has closed and finished animating out. */
  onClosed?: () => void;
}

/*
 * Asks before a document moves to a shared folder, where it belongs to
 * every member from then on. Render it inside the drawer it belongs on,
 * the row menu's, so it stacks on top of it on mobile like the delete
 * sheet.
 */
export const MoveDocumentDialog: FC<MoveDocumentDialogProps> = ({
  documentTitle,
  folder,
  open,
  onOpenChange,
  onConfirmed,
  onClosed,
}) => (
  <ResponsiveDialog
    open={open}
    onOpenChange={onOpenChange}
    onOpenChangeComplete={(nextOpen) => {
      if (!nextOpen) {
        onClosed?.();
      }
    }}
  >
    {folder && (
      <ResponsiveDialogContent
        minHeight={SIDEBAR_DRAWER_MAX_HEIGHT}
        maxHeight={SIDEBAR_DRAWER_MAX_HEIGHT}
      >
        <ResponsiveDialogContentInner
          footerArea={(
            <div className="flex items-center justify-end gap-2">
              <ResponsiveDialogClose
                render={(
                  <Button type="button" colorLight="transparent">
                    Cancel
                  </Button>
                )}
              />
              <Button
                type="button"
                onClick={() => {
                  onConfirmed();
                  onOpenChange(false);
                }}
              >
                Move
              </Button>
            </div>
          )}
        >
          <ResponsiveDialogTitle
            className="mb-2"
            render={<Typography variant="heading3" as="h2" />}
          >
            Move to shared folder
          </ResponsiveDialogTitle>
          <ResponsiveDialogDescription
            render={(
              <Typography
                variant="bodySmall"
                as="p"
                textColorLight="grey-600"
                textColorDark="grey-400"
              />
            )}
          >
            {`Everyone in “${folder.name}” will own “${documentTitle}” and `
              + 'can edit, move and delete it.'}
          </ResponsiveDialogDescription>
        </ResponsiveDialogContentInner>
      </ResponsiveDialogContent>
    )}
  </ResponsiveDialog>
);
