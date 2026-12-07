import { useEffect, useRef, useState, type FC } from 'react';
import { href, useFetcher } from 'react-router';
import { z } from 'zod';
import { ControlledForm } from '~/components/controlled-form/controlled-form';
import { folderCopies, MAX_FOLDER_NAME_LENGTH } from '~/constants/document';
import { useAppForm } from '~/hooks/use-app-form';
import type { action as createFolderAction } from '~/routes/folders';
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

export const folderFormSchema = z.object({
  name: z.string()
    .trim()
    .min(1, folderCopies.nameRequired)
    .max(MAX_FOLDER_NAME_LENGTH, folderCopies.nameTooLong),
});

export interface CreateFolderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The folder is created, right before the dialog closes. */
  onCreated: (folder: NavigationFolder) => void;
  /** The dialog has closed and finished animating out. */
  onClosed?: () => void;
  /** Shown below the name, like how many folders the free plan has. */
  hint?: string;
}

/*
 * Render it inside the drawer it belongs on, the folder switch's or the
 * row menu's: on mobile it then opens as a drawer stacked on top of it,
 * as tall as the sidebar so the sheets behind do not resize, everywhere
 * else as the centered dialog.
 */
export const CreateFolderDialog: FC<CreateFolderDialogProps> = ({
  open,
  onOpenChange,
  onCreated,
  onClosed,
  hint,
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
      <ResponsiveDialogContent
        minHeight={SIDEBAR_DRAWER_MAX_HEIGHT}
        maxHeight={SIDEBAR_DRAWER_MAX_HEIGHT}
      >
        <CreateFolderForm
          // Starts afresh each time it opens.
          key={closings}
          hint={hint}
          onCreated={(folder) => {
            onCreated(folder);
            onOpenChange(false);
          }}
        />
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};

const CreateFolderForm: FC<
  Pick<CreateFolderDialogProps, 'onCreated' | 'hint'>
> = ({ onCreated, hint }) => {
  const fetcher = useFetcher<typeof createFolderAction>();
  const handledRef = useRef(fetcher.data);
  const form = useAppForm({
    defaultValues: {
      name: '',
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
    onCreated(fetcher.data.folder);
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
                hint={hint}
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
