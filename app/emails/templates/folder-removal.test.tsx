import { render } from 'react-email';
import { describe, expect, it } from 'vitest';
import {
  FolderRemovalEmail,
  folderRemovalEmailSubject,
  type FolderRemovalEmailProps,
} from './folder-removal';

const props: FolderRemovalEmailProps = {
  removerName: 'Maria',
  folderName: 'Household',
};

describe('folderRemovalEmailSubject', () => {
  it('names who removed them from what', () => {
    expect(folderRemovalEmailSubject(props))
      .toBe('Maria removed you from the folder "Household"');
  });
});

describe('FolderRemovalEmail', () => {
  it('names the folder and who removed them', async () => {
    const text = await render(<FolderRemovalEmail {...props} />, {
      plainText: true,
    });

    expect(text).toContain('Maria removed you from the folder "Household"');
  });

  it('says what they lost and what stays', async () => {
    const text = await render(<FolderRemovalEmail {...props} />, {
      plainText: true,
    });

    expect(text).toMatch(/no longer open the folder or its documents/i);
    expect(text).toMatch(/stay with the people in the folder/i);
  });

  it('renders every size in pixels rather than rem', async () => {
    const html = await render(<FolderRemovalEmail {...props} />);

    expect(html).not.toMatch(/[\d.]+rem/);
  });

  it('matches the rendered markup', async () => {
    const html = await render(<FolderRemovalEmail {...props} />, {
      pretty: true,
    });

    expect(html).toMatchSnapshot();
  });

  it('matches the plain text body', async () => {
    const text = await render(<FolderRemovalEmail {...props} />, {
      plainText: true,
    });

    expect(text).toMatchSnapshot();
  });
});
