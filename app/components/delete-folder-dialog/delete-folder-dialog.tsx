import { useEffect, useRef, useState, type FC } from 'react';
import { href, useFetcher } from 'react-router';
import { AuthenticityTokenInput } from 'remix-utils/csrf/react';
import type { action as deleteFolderAction } from '~/routes/folder-delete';
import type { NavigationFolder } from '~/services/document';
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

export interface DeleteFolderDialogProps {
  /**
   * Keep it set while the dialog animates out, so the name does not
   * vanish from the copy mid-close.
   */
  folder: NavigationFolder | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /**
   * The folder is gone. The dialog closes once what it returns has
   * settled, so the sidebar can switch folders behind it.
   */
  onDeleted?: () => unknown;
  /** The dialog has closed and finished animating out. */
  onClosed?: () => void;
}

/*
 * Render it inside the drawer it belongs on, the folder menu's: on mobile
 * it then opens as a drawer stacked on top of it, as tall as the sidebar
 * so the sheets behind do not resize, everywhere else as the centered
 * dialog.
 *
 * Keep it mounted before there is a folder to delete: a drawer that
 * mounts already open skips its slide in.
 */
export const DeleteFolderDialog: FC<DeleteFolderDialogProps> = ({
  folder,
  open,
  onOpenChange,
  onDeleted,
  onClosed,
}) => {
  const [closings, setClosings] = useState(0);

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(nextOpen) => {
        if (!nextOpen) {
          setClosings(count => count + 1);
          onClosed?.();
        }
      }}
    >
      {folder && (
        <DeleteFolderDialogContent
          // Starts afresh each time, the last one stays busy until the
          // sheet is gone.
          key={closings}
          folder={folder}
          onOpenChange={onOpenChange}
          onDeleted={onDeleted}
        />
      )}
    </ResponsiveDialog>
  );
};

function getDeleteFolderDescription(folder: NavigationFolder) {
  const documents = folder.count === 0
    ? 'It has no documents.'
    : `Its ${folder.count === 1
      ? 'document stays'
      : `${folder.count} documents stay`} in All Docs.`;

  return `“${folder.name}” will be deleted. ${documents}`;
}

const DeleteFolderDialogContent: FC<
  { folder: NavigationFolder }
  & Pick<DeleteFolderDialogProps, 'onOpenChange' | 'onDeleted'>
> = ({ folder, onOpenChange, onDeleted }) => {
  const fetcher = useFetcher<typeof deleteFolderAction>();
  const handledRef = useRef(fetcher.data);
  const [isClosing, setIsClosing] = useState(false);

  useEffect(() => {
    if (
      fetcher.state !== 'idle'
      || !fetcher.data
      || fetcher.data === handledRef.current
    ) {
      return;
    }
    handledRef.current = fetcher.data;
    setIsClosing(true);

    void Promise.resolve(onDeleted?.()).then(() => onOpenChange(false));
  }, [fetcher.state, fetcher.data, onOpenChange, onDeleted]);

  return (
    <ResponsiveDialogContent
      minHeight={SIDEBAR_DRAWER_MAX_HEIGHT}
      maxHeight={SIDEBAR_DRAWER_MAX_HEIGHT}
    >
      <ResponsiveDialogContentInner
        footerArea={(
          <fetcher.Form
            method="post"
            action={href('/folders/:id/delete', { id: folder.id })}
            className="flex items-center justify-end gap-2"
          >
            <AuthenticityTokenInput />
            <ResponsiveDialogClose
              render={(
                <Button type="button" colorLight="transparent">
                  Cancel
                </Button>
              )}
            />
            <Button
              type="submit"
              colorLight="red-500"
              isLoading={fetcher.state !== 'idle' || isClosing}
            >
              Delete folder
            </Button>
          </fetcher.Form>
        )}
      >
        <ResponsiveDialogTitle
          className="mb-2"
          render={<Typography variant="heading3" as="h2" />}
        >
          Delete folder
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
          {getDeleteFolderDescription(folder)}
        </ResponsiveDialogDescription>
      </ResponsiveDialogContentInner>
    </ResponsiveDialogContent>
  );
};
