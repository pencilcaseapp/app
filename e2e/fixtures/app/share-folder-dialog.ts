import { expect, type Locator, type Page } from '@playwright/test';
import { waitForPost } from './wait-for-post';

/** The dialog behind Share in a folder's menu, with the folder's people. */
export class ShareFolderDialog {
  constructor(readonly page: Page) {}

  private get dialog(): Locator {
    return this.page.getByRole('dialog', { name: 'Share folder' });
  }

  /** Opens the dialog of the folder the switch shows. */
  async open(folder: string): Promise<void> {
    await this.page.getByRole('button', { name: `Options for ${folder}` })
      .click();
    await this.page.getByRole('menuitem', { name: 'Share' }).click();
    await expect(this.dialog).toBeVisible();
  }

  /** Invites the address, which needs the paid plan. */
  async invite(email: string): Promise<void> {
    await this.dialog.getByLabel('Email address').fill(email);

    const invited = waitForPost(this.page, '/invite');
    await this.dialog.getByRole('button', { name: 'Invite' }).click();
    const invitedResponse = await invited;
    expect(invitedResponse.ok()).toBeTruthy();
    await expect(this.dialog.getByRole('listitem').filter({ hasText: email }))
      .toBeVisible();
  }

  /** Takes a member out through their row and the confirmation. */
  async removeMember(nameOrEmail: string): Promise<void> {
    await this.dialog
      .getByRole('button', { name: `Options for ${nameOrEmail}` })
      .click();
    await this.page.getByRole('menuitem', { name: 'Remove access' }).click();

    const confirmation
      = this.page.getByRole('dialog', { name: 'Remove access' });
    const removed = waitForPost(this.page, '/remove');
    await confirmation.getByRole('button', { name: 'Remove access' }).click();
    const removedResponse = await removed;
    expect(removedResponse.ok()).toBeTruthy();
  }
}
