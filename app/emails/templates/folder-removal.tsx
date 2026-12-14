import { Layout } from '../ui/layout/layout';
import { Typography } from '../ui/typography/typography';

const preview = 'You can no longer open the folder or its documents.';

const consequence = 'You can no longer open the folder or its documents. '
  + 'Documents you created in it stay with the people in the folder.';

const closing = 'If you think this was a mistake, ask someone in the '
  + 'folder to invite you again.';

export interface FolderRemovalEmailProps {
  removerName: string;
  folderName: string;
}

export function folderRemovalEmailSubject(input: {
  removerName: string;
  folderName: string;
}) {
  return `${input.removerName} removed you from the folder `
    + `"${input.folderName}"`;
}

/*
 * Tells a member that somebody else took them out of a folder. Nothing
 * is sent to whoever leaves on their own.
 */
export function FolderRemovalEmail({
  removerName,
  folderName,
}: FolderRemovalEmailProps) {
  const opening = `${removerName} removed you from the folder `
    + `"${folderName}" in pencil case.`;

  return (
    <Layout preview={preview}>
      <Typography
        variant="heading2"
        as="h1"
        textAlign="center"
        className="mb-3"
      >
        Access
        <br />
        Removed
      </Typography>
      <Typography variant="bodySmall" textAlign="center" className="mb-3">
        {opening}
      </Typography>
      <Typography variant="bodySmall" textAlign="center" className="mb-6">
        {consequence}
      </Typography>
      <Typography variant="bodyTiny" textAlign="center" textColor="grey-600">
        {closing}
      </Typography>
    </Layout>
  );
}

FolderRemovalEmail.PreviewProps = {
  removerName: 'Maria',
  folderName: 'Household',
} satisfies FolderRemovalEmailProps;

export default FolderRemovalEmail;
