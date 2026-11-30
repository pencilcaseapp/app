import { describe, expect, it } from 'vitest';
import { getFolderSearchParam } from './document-folder';

describe('getFolderSearchParam', () => {
  it('reads the folder a URL names', () => {
    expect(getFolderSearchParam('http://localhost/doc/a?folder=shared'))
      .toBe('shared');
    expect(getFolderSearchParam('http://localhost/doc/a?folder=deleted'))
      .toBe('deleted');
  });

  it('reads the id of a folder the user made', () => {
    const id = '0b7a6c1e-3f0d-4e8a-9b52-6d1f2c3a4b5c';

    expect(getFolderSearchParam(`http://localhost/doc/a?folder=${id}`))
      .toBe(id);
  });

  it('ignores a missing or unknown folder', () => {
    expect(getFolderSearchParam('http://localhost/doc/a')).toBeUndefined();
    expect(getFolderSearchParam('http://localhost/doc/a?folder=trash'))
      .toBeUndefined();
  });
});
