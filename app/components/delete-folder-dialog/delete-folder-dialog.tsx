import { useEffect, useRef, useState, type FC } from 'react';
import { href, useFetcher, useNavigate, useParams } from 'react-router';
import { AuthenticityTokenInput } from 'remix-utils/csrf/react';
import { DELETED_DOCUMENT_RETENTION_DAYS } from '~/constants/document';
import { SearchParamNavigation } from '~/constants/search-params';
import { useLeavingDocument } from '~/contexts/leaving-document';
import type { action as deleteFolderAction } from '~/routes/folder-delete';
import type { action as leaveFolderAction } from '~/routes/folder-leave';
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
  /**
   * The share folder dialog opens it from one's own row, whose menu
   * item is Remove access, and has it say the same.
   */
  title?: string;
  confirmLabel?: string;
}

/*
 * Deletes a folder, or leaves it when others are in it too: the folder
 * and its documents then stay for them. It says Delete folder either
 * way, and the description says which of the two happens.
 *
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
  title = 'Delete folder',
  confirmLabel = 'Delete folder',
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
          title={title}
          confirmLabel={confirmLabel}
        />
      )}
    </ResponsiveDialog>
  );
};

function getDeleteFolderDescription(folder: NavigationFolder) {
  const days = DELETED_DOCUMENT_RETENTION_DAYS;

  if (folder.isShared) {
    return `You will lose access to “${folder.name}” and its documents.`
      + ' They stay for everyone else in the folder.';
  }

  if (folder.count === 0) {
    return `“${folder.name}” will be deleted. It has no documents.`;
  }

  if (folder.count === 1) {
    return `“${folder.name}” and its document will be deleted. You can`
      + ` restore the document from Deleted for ${days} days, after that it`
      + ' is permanently deleted.';
  }

  return `“${folder.name}” and its ${folder.count} documents will be`
    + ` deleted. You can restore them from Deleted for ${days} days, after`
    + ' that they are permanently deleted.';
}

const DeleteFolderDialogContent: FC<
  { folder: NavigationFolder; title: string; confirmLabel: string }
  & Pick<DeleteFolderDialogProps, 'onOpenChange' | 'onDeleted'>
> = ({ folder, onOpenChange, onDeleted, title, confirmLabel }) => {
  const fetcher
    = useFetcher<typeof deleteFolderAction | typeof leaveFolderAction>();
  const navigate = useNavigate();
  const params = useParams();
  const handledRef = useRef(fetcher.data);
  const [isClosing, setIsClosing] = useState(false);
  const { setLeavingDocument } = useLeavingDocument();
  const action = folder.isShared ? '/folders/:id/leave' : '/folders/:id/delete';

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

    const isOpenDocumentDeleted = !!params.id
      && fetcher.data.documentIds.includes(params.id);

    const close = async () => {
      await onDeleted?.();
      setLeavingDocument(null);
      onOpenChange(false);
    };

    if (!isOpenDocumentDeleted) {
      void close();
      return;
    }

    // Like deleting the open document on its own: the start page opens
    // the most recently edited document of All Docs instead. Before the
    // switch to All Docs, which would reload the deleted one on the way.
    const startPageSearch = new URLSearchParams({
      [SearchParamNavigation.Folder]: 'all',
    });
    const startPage = { pathname: href('/'), search: `${startPageSearch}` };
    void Promise.resolve(navigate(startPage, { replace: true })).then(close);
  }, [
    fetcher.state,
    fetcher.data,
    onOpenChange,
    onDeleted,
    navigate,
    params.id,
    setLeavingDocument,
  ]);

  return (
    <ResponsiveDialogContent
      minHeight={SIDEBAR_DRAWER_MAX_HEIGHT}
      maxHeight={SIDEBAR_DRAWER_MAX_HEIGHT}
    >
      <ResponsiveDialogContentInner
        footerArea={(
          <fetcher.Form
            method="post"
            action={href(action, { id: folder.id })}
            className="flex items-center justify-end gap-2"
            // The open document may be one of the folder's, whose
            // connection the server closes on the way out.
            onSubmit={() => setLeavingDocument(params.id ?? null)}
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
              {confirmLabel}
            </Button>
          </fetcher.Form>
        )}
      >
        <ResponsiveDialogTitle
          className="mb-2"
          render={<Typography variant="heading3" as="h2" />}
        >
          {title}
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
