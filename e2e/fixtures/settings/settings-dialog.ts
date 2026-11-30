import { expect, type Locator, type Page } from '@playwright/test';

/** `/doc/:id/settings/*`: the settings dialog over the document. */
export class SettingsDialog {
  readonly dialog: Locator;
  readonly nameField: Locator;
  readonly newsletterCheckbox: Locator;
  readonly upgradeLink: Locator;
  readonly manageSubscriptionLink: Locator;

  constructor(readonly page: Page) {
    this.dialog = page.getByRole('dialog');
    this.nameField = page.getByLabel('Name');
    this.newsletterCheckbox = page.getByLabel('Subscribe to Newsletter');
    this.upgradeLink = this.dialog
      .getByRole('link', { name: 'Upgrade to Pro' });
    this.manageSubscriptionLink = page
      .getByRole('link', { name: 'Manage subscription' });
  }

  /**
   * Opens the dialog from the sidebar, which skips the menu page and
   * lands on the account section on a desktop viewport.
   */
  async open(): Promise<void> {
    await this.page.getByRole('link', { name: 'Settings' }).click();
    await expect(this.page).toHaveURL(/\/settings\/account(\?|$)/);
  }

  async saveAccount(): Promise<void> {
    await this.page.getByRole('button', { name: 'Save' }).click();
    await expect(this.page.getByText('Your account has been updated'))
      .toBeVisible();
  }

  /** Deletes the account through the danger zone and its confirmation. */
  async deleteAccount(): Promise<void> {
    await this.page.getByRole('region', { name: 'Danger zone' })
      .getByRole('button', { name: 'Delete account' })
      .click();
    await this.page.getByRole('dialog', { name: 'Delete your account?' })
      .getByRole('button', { name: 'Delete account' })
      .click();
  }
}
