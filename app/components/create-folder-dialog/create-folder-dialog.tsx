import { useEffect, useRef, useState, type FC } from 'react';
import { href, useFetcher } from 'react-router';
import { z } from 'zod';
import { ControlledForm } from '~/components/controlled-form/controlled-form';
import { folderCopies, MAX_FOLDER_NAME_LENGTH } from '~/constants/document';
import { useAppForm } from '~/hooks/use-app-form';
import type { action as createFolderAction } from '~/routes/folders';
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

const folderNameSchema = z.string()
  .trim()
  .min(1, folderCopies.nameRequired)
  .max(MAX_FOLDER_NAME_LENGTH, folderCopies.nameTooLong);

export const folderFormSchema = z.object({
  name: folderNameSchema,
});

export interface CreateFolderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The names of the user's folders, none of which a new one may take. */
  folderNames: string[];
  /** The folder is created, right before the dialog closes. */
  onCreated: (folderId: string) => void;
}

/*
 * Render it inside the drawer it belongs on, the folder switch's: on
 * mobile it then opens as a drawer stacked on top of it, as tall as the
 * sidebar so the sheets behind do not resize, everywhere else as the
 * centered dialog.
 */
export const CreateFolderDialog: FC<CreateFolderDialogProps> = ({
  open,
  onOpenChange,
  folderNames,
  onCreated,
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
        <CreateFolderForm
          // Starts afresh each time it opens.
          key={closings}
          folderNames={folderNames}
          onCreated={(folderId) => {
            onCreated(folderId);
            onOpenChange(false);
          }}
        />
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};

const CreateFolderForm: FC<
  Pick<CreateFolderDialogProps, 'folderNames' | 'onCreated'>
> = ({ folderNames, onCreated }) => {
  const fetcher = useFetcher<typeof createFolderAction>();
  const handledRef = useRef(fetcher.data);
  const takenNames = new Set(folderNames.map(name => name.toLowerCase()));
  const form = useAppForm({
    defaultValues: {
      name: '',
    },
    validators: {
      onSubmit: z.object({
        name: folderNameSchema.refine(
          name => !takenNames.has(name.toLowerCase()),
          folderCopies.nameTaken,
        ),
      }),
    },
  }, { fetcher });

  useEffect(() => {
    if (!fetcher.data?.ok || fetcher.data === handledRef.current) {
      return;
    }

    handledRef.current = fetcher.data;
    onCreated(fetcher.data.folder.id);
  }, [fetcher.data, onCreated]);

  const error = fetcher.data && !fetcher.data.ok ? fetcher.data.error : null;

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
            <form.SubmitButton>Create folder</form.SubmitButton>
          </form.AppForm>
        </div>
      )}
    >
      <ResponsiveDialogTitle
        className="mb-4"
        render={<Typography variant="heading3" as="h2" />}
      >
        New folder
      </ResponsiveDialogTitle>
      <ControlledForm form={form} action={href('/folders')} noValidate>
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
              />
            )}
          </form.AppField>
          {error && (
            <Typography
              as="p"
              variant="bodyTiny"
              textColorLight="red-500"
              textColorDark="red-500"
              role="alert"
            >
              {error}
            </Typography>
          )}
        </div>
      </ControlledForm>
    </ResponsiveDialogContentInner>
  );
};
