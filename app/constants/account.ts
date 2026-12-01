import { DAY_MS } from '~/constants/time';

/**
 * How long a deleted account can be restored by signing in again before
 * it is purged, along with everything it owns.
 */
export const DELETED_ACCOUNT_RETENTION_DAYS = 30;

export const DELETED_ACCOUNT_RETENTION_MS
  = DELETED_ACCOUNT_RETENTION_DAYS * DAY_MS;

/** A name opens the subject of the invites its account sends. */
export const MAX_ACCOUNT_NAME_LENGTH = 60;

export const accountCopies = {
  nameTooLong: `Please use at most ${MAX_ACCOUNT_NAME_LENGTH} characters.`,
  restored: 'Welcome back, account restored',
  deletionFailed: 'Your account could not be deleted. Please try again.',
};
