import { Layout } from '../ui/layout/layout';
import { LinkButton } from '../ui/link-button/link-button';
import { Typography } from '../ui/typography/typography';

const preview = 'Open it in pencil case by signing in with this address.';

const signIn = 'Sign in with this email address to open it. We send a code '
  + 'to the same address, so there is no password to remember.';

const closing = 'Everyone in the folder can edit, share and delete its '
  + 'documents. If you were not expecting this, you can ignore this email.';

const previewUrl = 'https://pencilcase.app/folder/'
  + '2f4c9b1e-0c3a-4f2b-9c7e-1a2b3c4d5e6f';

export interface FolderInviteEmailProps {
  inviterName: string;
  folderName: string;
  folderUrl: string;
}

export function folderInviteEmailSubject(input: {
  inviterName: string;
  folderName: string;
}) {
  return `${input.inviterName} invited you to the folder `
    + `"${input.folderName}"`;
}

/*
 * The invite to a folder. Opening the link while signed in with the
 * invited address accepts it, which makes the recipient a member of the
 * folder, so there is no separate acceptance step.
 */
export function FolderInviteEmail({
  inviterName,
  folderName,
  folderUrl,
}: FolderInviteEmailProps) {
  const opening = `${inviterName} invited you to the folder `
    + `"${folderName}" in pencil case.`;

  return (
    <Layout preview={preview}>
      <Typography
        variant="heading2"
        as="h1"
        textAlign="center"
        className="mb-3"
      >
        You&apos;ve Been
        <br />
        Invited
      </Typography>
      <Typography variant="bodySmall" textAlign="center" className="mb-3">
        {opening}
      </Typography>
      <Typography variant="bodySmall" textAlign="center" className="mb-6">
        {signIn}
      </Typography>
      <LinkButton href={folderUrl} className="mb-6">
        Open the folder
      </LinkButton>
      <Typography variant="bodyTiny" textAlign="center" textColor="grey-600">
        {closing}
      </Typography>
    </Layout>
  );
}

FolderInviteEmail.PreviewProps = {
  inviterName: 'Alex',
  folderName: 'Household',
  folderUrl: previewUrl,
} satisfies FolderInviteEmailProps;

export default FolderInviteEmail;
