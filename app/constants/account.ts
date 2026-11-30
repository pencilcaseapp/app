import { DAY_MS } from '~/constants/time';

/**
 * How long a deleted account can be restored by signing in again before
 * it is purged, along with everything it owns.
 */
export const DELETED_ACCOUNT_RETENTION_DAYS = 30;

export const DELETED_ACCOUNT_RETENTION_MS
  = DELETED_ACCOUNT_RETENTION_DAYS * DAY_MS;

export const accountCopies = {
  restored: 'Welcome back, account restored',
  deletionFailed: 'Your account could not be deleted. Please try again.',
};
