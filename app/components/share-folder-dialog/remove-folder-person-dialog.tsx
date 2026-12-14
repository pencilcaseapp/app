import { useEffect, useState, type FC } from 'react';
import { href, useFetcher } from 'react-router';
import { AuthenticityTokenInput } from 'remix-utils/csrf/react';
import type { action as removePersonAction } from '~/routes/folder-person-remove';
import type { FolderPerson, NavigationFolder } from '~/services/document';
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
import { getDisplayName } from '~/utils/display-name';

export interface RemoveFolderPersonDialogProps {
  folder: NavigationFolder;
  /**
   * Keep it set while the dialog animates out, so the name does not
   * vanish from the copy mid-close.
   */
  person: FolderPerson | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/*
 * Asks before a member is taken out of a folder, who loses every
 * document in it at once. Rendered inside the share folder dialog, it
 * stacks on it as a dialog or, on mobile, as a drawer of its height.
 */
export const RemoveFolderPersonDialog: FC<RemoveFolderPersonDialogProps> = ({
  folder,
  person,
  open,
  onOpenChange,
}) => {
  const [closings, setClosings] = useState(0);

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(nextOpen) => {
        if (!nextOpen) {
          setClosings(count => count + 1);
        }
      }}
    >
      {person && (
        <RemoveFolderPersonContent
          // Starts afresh each time, the last one stays busy until the
          // dialog is gone.
          key={closings}
          folder={folder}
          person={person}
          onOpenChange={onOpenChange}
        />
      )}
    </ResponsiveDialog>
  );
};

const RemoveFolderPersonContent: FC<{
  folder: NavigationFolder;
  person: FolderPerson;
  onOpenChange: (open: boolean) => void;
}> = ({ folder, person, onOpenChange }) => {
  const fetcher = useFetcher<typeof removePersonAction>();
  const isRemoved = fetcher.state === 'idle' && fetcher.data?.ok === true;

  // Idle again means the people list has loaded without the person.
  useEffect(() => {
    if (isRemoved) {
      onOpenChange(false);
    }
  }, [isRemoved, onOpenChange]);

  return (
    <ResponsiveDialogContent
      minHeight={SIDEBAR_DRAWER_MAX_HEIGHT}
      maxHeight={SIDEBAR_DRAWER_MAX_HEIGHT}
    >
      <ResponsiveDialogContentInner
        footerArea={(
          <fetcher.Form
            method="post"
            action={href('/folders/:id/people/:personId/remove', {
              id: folder.id,
              personId: person.id,
            })}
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
              isLoading={fetcher.state !== 'idle' || isRemoved}
            >
              Remove from folder
            </Button>
          </fetcher.Form>
        )}
      >
        <ResponsiveDialogTitle
          className="mb-2"
          render={<Typography variant="heading3" as="h2" />}
        >
          Remove from folder?
        </ResponsiveDialogTitle>
        <ResponsiveDialogDescription
          render={(
            <Typography
              variant="bodySmall"
              as="p"
              textColorLight="grey-600"
              textColorDark="grey-400"
              className="text-pretty"
            />
          )}
        >
          {`${getDisplayName(person)} will lose access to “${folder.name}”`
            + ' and its documents. The documents stay for everyone else'
            + ' in the folder.'}
        </ResponsiveDialogDescription>
      </ResponsiveDialogContentInner>
    </ResponsiveDialogContent>
  );
};
