import { describe, expect, it } from 'vitest';
import { MAX_ACCOUNT_NAME_LENGTH } from '~/constants/account';
import { accountNameSchema } from './account-form';

describe('accountNameSchema', () => {
  it('takes a name and trims it', () => {
    expect(accountNameSchema.parse(' Ada Lovelace ')).toBe('Ada Lovelace');
  });

  it('takes no name at all', () => {
    expect(accountNameSchema.parse(undefined)).toBeUndefined();
  });

  it('refuses a name longer than the limit', () => {
    const name = 'a'.repeat(MAX_ACCOUNT_NAME_LENGTH + 1);

    expect(accountNameSchema.safeParse(name).success).toBe(false);
  });

  it('refuses a name with a line break', () => {
    expect(accountNameSchema.safeParse('Ada\nLovelace').success).toBe(false);
  });
});
