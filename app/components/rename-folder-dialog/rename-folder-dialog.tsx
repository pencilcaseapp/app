import { useEffect, useRef, useState, type FC } from 'react';
import { href, useFetcher } from 'react-router';
import { ControlledForm } from '~/components/controlled-form/controlled-form';
import { folderFormSchema } from '~/components/create-folder-dialog/create-folder-dialog';
import { MAX_FOLDER_NAME_LENGTH } from '~/constants/document';
import { useAppForm } from '~/hooks/use-app-form';
import type { action as renameFolderAction } from '~/routes/folder-rename';
import type { NavigationFolder } from '~/services/document';
import { Button } from '~/ui/button/button';
import {
  ResponsiveDialog,
  ResponsiveDialogClose,
  ResponsiveDialogTitle,
} from '~/ui/responsive-dialog/responsive-dialog';
import { ResponsiveDialogContent } from '~/ui/responsive-dialog/responsive-dialog-content';
import { ResponsiveDialogContentInner } from '~/ui/responsive-dialog/responsive-dialog-content-inner';
import { SIDEBAR_DRAWER_MAX_HEIGHT } from '~/ui/sidebar/sidebar';
import { Typography } from '~/ui/typography/typography';

/**
 * The key of the fetcher renaming a folder, followed by the folder's id:
 * the folder switch shows the new name while it runs.
 */
export const RENAME_FOLDER_FETCHER_PREFIX = 'rename-folder:';

export interface RenameFolderDialogProps {
  folder: NavigationFolder;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The folder is renamed, right before the dialog closes. */
  onRenamed?: () => void;
}

/*
 * Render it inside the drawer it belongs on, the folder menu's: on mobile
 * it then opens as a drawer stacked on top of it, as tall as the sidebar
 * so the sheets behind do not resize, everywhere else as the centered
 * dialog.
 */
export const RenameFolderDialog: FC<RenameFolderDialogProps> = ({
  folder,
  open,
  onOpenChange,
  onRenamed,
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
      <ResponsiveDialogContent
        minHeight={SIDEBAR_DRAWER_MAX_HEIGHT}
        maxHeight={SIDEBAR_DRAWER_MAX_HEIGHT}
      >
        <RenameFolderForm
          // Starts afresh with the current name each time it opens.
          key={closings}
          folder={folder}
          onRenamed={() => {
            onRenamed?.();
            onOpenChange(false);
          }}
        />
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};

const RenameFolderForm: FC<{
  folder: NavigationFolder;
  onRenamed: () => void;
}> = ({ folder, onRenamed }) => {
  const fetcher = useFetcher<typeof renameFolderAction>({
    key: `${RENAME_FOLDER_FETCHER_PREFIX}${folder.id}`,
  });
  const handledRef = useRef(fetcher.data);
  const form = useAppForm({
    defaultValues: {
      name: folder.name,
    },
    validators: {
      onSubmit: folderFormSchema,
    },
  }, { fetcher });

  useEffect(() => {
    if (!fetcher.data?.ok || fetcher.data === handledRef.current) {
      return;
    }

    handledRef.current = fetcher.data;
    onRenamed();
  }, [fetcher.data, onRenamed]);

  return (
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
          <form.AppForm>
            <form.SubmitButton>Rename</form.SubmitButton>
          </form.AppForm>
        </div>
      )}
    >
      <ResponsiveDialogTitle
        className="mb-4"
        render={<Typography variant="heading3" as="h2" />}
      >
        Rename folder
      </ResponsiveDialogTitle>
      <ControlledForm
        form={form}
        action={href('/folders/:id/rename', { id: folder.id })}
        noValidate
      >
        <div className="flex flex-col gap-5">
          <form.AppField name="name">
            {field => (
              <field.TextField
                label="Name"
                autoComplete="off"
                data-1p-ignore
                data-lpignore="true"
                enterKeyHint="done"
                maxLength={MAX_FOLDER_NAME_LENGTH}
                onFocus={event => event.target.select()}
              />
            )}
          </form.AppField>
        </div>
      </ControlledForm>
    </ResponsiveDialogContentInner>
  );
};
