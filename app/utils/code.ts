import argon2 from 'argon2';
import { randomInt } from 'node:crypto';

/**
 * A six digit code to e-mail and the hash to store of it. A test account
 * passes its fixed code instead of drawing one.
 */
export async function createCode(fixedCode?: string) {
  const code = fixedCode ?? randomInt(100000, 1000000).toString();
  const codeHash = await argon2.hash(code);

  return { code, codeHash };
}
