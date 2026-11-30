import { describe, expect, it } from 'vitest';
import { getFolderSearchParam, shortenFolderName } from './document-folder';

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

describe('shortenFolderName', () => {
  it('keeps a short name', () => {
    expect(shortenFolderName('Work')).toBe('Work');
    expect(shortenFolderName('Eighteen character')).toBe('Eighteen character');
  });

  it('cuts a long name short', () => {
    expect(shortenFolderName('Quarterly planning notes'))
      .toBe('Quarterly plannin…');
    expect(shortenFolderName('Client work done well'))
      .toBe('Client work done…');
  });
});
