/*
 * The codes we e-mail, for signing in and for changing the address, share
 * their limits. A wrong code burns an attempt and the last one expires
 * the code, so six digits cannot be guessed within the fifteen minutes
 * it lives.
 */
export const MAX_CODE_ATTEMPTS = 5;

export const CODE_REQUEST_LIMIT = 3;
export const CODE_REQUEST_WINDOW_MS = 15 * 60 * 1000;
