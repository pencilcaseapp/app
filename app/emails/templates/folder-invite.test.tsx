import { render } from 'react-email';
import { describe, expect, it } from 'vitest';
import {
  FolderInviteEmail,
  folderInviteEmailSubject,
  type FolderInviteEmailProps,
} from './folder-invite';

const folderUrl = 'https://pencilcase.app/folder/folder-id';

const props: FolderInviteEmailProps = {
  inviterName: 'Alex',
  folderName: 'Household',
  folderUrl,
};

describe('folderInviteEmailSubject', () => {
  it('names who invited to what, so the invite is recognisable in the '
    + 'inbox', () => {
    expect(folderInviteEmailSubject({
      inviterName: 'Alex',
      folderName: 'Household',
    })).toBe('Alex invited you to the folder "Household"');
  });
});

describe('FolderInviteEmail', () => {
  it('links to the folder, which is what accepting the invite is', async () => {
    const html = await render(<FolderInviteEmail {...props} />);

    expect(html).toContain(`href="${folderUrl}"`);
  });

  it('names the folder and who invited to it', async () => {
    const text = await render(<FolderInviteEmail {...props} />, {
      plainText: true,
    });

    expect(text).toContain('Alex invited you to the folder "Household"');
  });

  it('says which address to sign in with, since that is the account the '
    + 'invite is for', async () => {
    const text = await render(<FolderInviteEmail {...props} />, {
      plainText: true,
    });

    expect(text).toMatch(/sign in with this email address/i);
  });

  it('renders every size in pixels rather than rem', async () => {
    const html = await render(<FolderInviteEmail {...props} />);

    expect(html).not.toMatch(/[\d.]+rem/);
  });

  it('matches the rendered markup', async () => {
    const html = await render(<FolderInviteEmail {...props} />, {
      pretty: true,
    });

    expect(html).toMatchSnapshot();
  });

  it('matches the plain text body', async () => {
    const text = await render(<FolderInviteEmail {...props} />, {
      plainText: true,
    });

    expect(text).toMatchSnapshot();
  });
});
