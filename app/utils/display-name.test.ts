import { describe, expect, test } from 'vitest';
import { getDisplayName } from './display-name';

describe('getDisplayName', () => {
  test('uses the name', () => {
    expect(getDisplayName({ name: 'Ada', email: 'ada@example.com' }))
      .toBe('Ada');
  });

  test.each([null, ''])('falls back to the email for %j', (name) => {
    expect(getDisplayName({ name, email: 'ada@example.com' }))
      .toBe('ada@example.com');
  });
});
