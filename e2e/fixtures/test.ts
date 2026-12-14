import { test as base, type Browser } from '@playwright/test';
import { signIn } from '../utils/sign-in';
import {
  createProTestAccountEmail,
  createTestAccountEmail,
} from '../utils/test-accounts';
import { AppUser } from './app-user';

interface AppUserFixtures {
  /** The shared storage-state user signed in by `auth.setup.ts`. */
  user: AppUser;
  /** A user created fresh for this test, in a context of their own. */
  userA: AppUser;
  /** A second fresh user, isolated from `userA`. */
  userB: AppUser;
  /** A fresh user on the paid plan, without a checkout. */
  proUser: AppUser;
}

// Playwright calls the second fixture parameter `use`, which the React
// hooks lint rule reads as a hook — `provide` is the same callback.
export const test = base.extend<AppUserFixtures>({
  user: async ({ page }, provide) => {
    await provide(new AppUser(page));
  },
  userA: async ({ browser, baseURL }, provide) => {
    await provideFreshUser(
      browser,
      baseURL,
      createTestAccountEmail('a'),
      provide,
    );
  },
  userB: async ({ browser, baseURL }, provide) => {
    await provideFreshUser(
      browser,
      baseURL,
      createTestAccountEmail('b'),
      provide,
    );
  },
  proUser: async ({ browser, baseURL }, provide) => {
    const email = createProTestAccountEmail('pro');
    await provideFreshUser(browser, baseURL, email, provide);
  },
});

export { expect } from '@playwright/test';

/**
 * Signs a brand new test account in through the form in a browser context
 * of their own, so a test can put several users into the same document
 * without them sharing cookies. A fresh user also keeps the sidebar
 * assertions independent of documents left behind by earlier runs.
 */
async function provideFreshUser(
  browser: Browser,
  baseURL: string | undefined,
  email: string,
  provide: (user: AppUser) => Promise<void>,
): Promise<void> {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  await signIn(page, email);

  await provide(new AppUser(page, email));
  await context.close();
}
