export enum LiveCloseReason {
  AccessRevoked = 'access-revoked',
}

/**
 * The largest message the live server reads from a client. A keystroke is
 * a few bytes and a long paste a few hundred kilobytes, while the socket's
 * own default would let one message hold a hundred megabytes in memory.
 */
export const MAX_LIVE_MESSAGE_BYTES = 5 * 1024 * 1024;
