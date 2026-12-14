import { useEffect, useRef, type FC } from 'react';
import { href, useFetcher } from 'react-router';
import { z } from 'zod';
import { ControlledForm } from '~/components/controlled-form/controlled-form';
import { ControlledSubmitButton } from '~/components/controlled-submit-button/controlled-submit-button';
import { documentInviteCopies } from '~/constants/document';
import { useAppForm } from '~/hooks/use-app-form';
import { useEmitToast } from '~/hooks/use-toast';
import type { action as inviteAction } from '~/routes/folder-invite';
import { Typography } from '~/ui/typography/typography';

export const folderInviteFormSchema = z.object({
  email: z.email(documentInviteCopies.invalidEmail),
});

/*
 * The address to invite to a folder and the button that sends it, the
 * document's invite form without an access to choose. Posts to the
 * folder's invite route, which answers with the reason when no invite
 * went out.
 */
export const FolderInviteForm: FC<{ folderId: string }> = ({ folderId }) => {
  const fetcher = useFetcher<typeof inviteAction>();
  const handledRef = useRef(fetcher.data);
  const emitToast = useEmitToast();
  const form = useAppForm({
    defaultValues: {
      email: '',
    },
    validators: {
      onSubmit: folderInviteFormSchema,
    },
  }, { fetcher });

  useEffect(() => {
    if (!fetcher.data?.ok || fetcher.data === handledRef.current) {
      return;
    }

    handledRef.current = fetcher.data;
    form.resetField('email');
    emitToast({
      type: 'success',
      title: `Invite sent to ${fetcher.data.invited.email}`,
    });
  }, [fetcher.data, form, emitToast]);

  const error = fetcher.data && !fetcher.data.ok ? fetcher.data.error : null;

  return (
    // The schema checks the address on submit, which the browser's own
    // check of an email input would otherwise get in before.
    <ControlledForm
      form={form}
      action={href('/folders/:id/invite', { id: folderId })}
      noValidate
    >
      <div className="flex items-start gap-2">
        <form.AppField name="email">
          {field => (
            <field.TextField
              type="email"
              aria-label="Email address"
              placeholder="name@mail.com"
              // The address is somebody else's, so neither the browser
              // nor a password manager should offer the member's own.
              autoComplete="off"
              data-1p-ignore
              data-lpignore="true"
              data-bwignore
              data-form-type="other"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="send"
              className="min-w-0 flex-1"
            />
          )}
        </form.AppField>
        <ControlledSubmitButton className="shrink-0 lg:h-11">
          Invite
        </ControlledSubmitButton>
      </div>
      {error && (
        <Typography
          as="p"
          variant="bodyTiny"
          textColorLight="red-500"
          textColorDark="red-500"
          role="alert"
          className="mt-2"
        >
          {error}
        </Typography>
      )}
    </ControlledForm>
  );
};
