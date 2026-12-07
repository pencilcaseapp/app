import { expect, type Locator, type Page } from '@playwright/test';
import { waitForPost } from './wait-for-post';

/** A fixed folder, or the name of one the user made. */
type SidebarFolder = 'All Docs' | 'Shared with you' | 'Deleted' | string;

/** The navigation next to the document: its folders and row menus. */
export class Sidebar {
  constructor(readonly page: Page) {}

  get upgradeLink(): Locator {
    return this.page.getByRole('link', { name: 'Upgrade to Pro' });
  }

  /** A document link in the folder the navigation lists, see `openFolder`. */
  document(title: string): Locator {
    return this.list.getByRole('link', { name: title });
  }

  /** The switch on top of the navigation, labelled with its folder. */
  get folderSwitch(): Locator {
    return this.page.locator('nav').getByRole('combobox');
  }

  /** Lists another folder through the switch on top of the navigation. */
  async openFolder(folder: SidebarFolder): Promise<void> {
    const trigger = this.folderSwitch;

    const label = await trigger.textContent();
    if (label?.startsWith(folder)) {
      return;
    }

    // A tab that has just loaded can close the list again before the
    // option is clicked, so the switch is opened until the click lands.
    const option = this.page
      .getByRole('option', { name: new RegExp(`^${folder}`) });
    await expect(async () => {
      await trigger.click();
      await option.click({ timeout: 2000 });
    }).toPass();
    await expect(this.page.locator('nav [aria-busy=true]')).toHaveCount(0);
  }

  /** Makes a folder through the switch, which then lists it. */
  async createFolder(name: string): Promise<void> {
    await this.folderSwitch.click();
    await this.page.getByRole('option', { name: 'New folder' }).click();

    const dialog = this.page.getByRole('dialog', { name: 'New folder' });
    await dialog.getByLabel('Name').fill(name);
    await dialog.getByRole('button', { name: 'Create folder' }).click();
    await expect(this.folderSwitch).toHaveText(new RegExp(`^${name}`));
    await expect(this.page.locator('nav [aria-busy=true]')).toHaveCount(0);
  }

  /**
   * Deletes the folder the switch shows through its menu and the
   * confirmation, which switches to All Docs.
   */
  async deleteFolder(name: string): Promise<void> {
    await this.page.getByRole('button', { name: `Options for ${name}` })
      .click();
    await this.page.getByRole('menuitem', { name: 'Delete folder' }).click();

    const dialog = this.page.getByRole('dialog', { name: 'Delete folder' });
    await expect(dialog).toContainText(`“${name}”`);
    await dialog.getByRole('button', { name: 'Delete folder' }).click();
    await expect(dialog).toBeHidden();
    await expect(this.folderSwitch).toHaveText(/^All Docs/);
  }

  /** Creates a document through the sidebar and waits until it is open. */
  async createDocument(): Promise<void> {
    const from = this.page.url();
    // The open document's editor stays a moment after the URL changed,
    // and waiting for the new one to sync would find the old one.
    const previousEditor = await this.page
      .locator('[data-lexical-editor]')
      .elementHandle();
    await this.page.getByRole('link', { name: 'Create Doc' }).click();
    await this.page.waitForURL(url => url.href !== from);
    await previousEditor?.waitForElementState('hidden');
  }

  /**
   * Deletes the document through its row menu and the confirmation, or
   * removes it from the user's documents when somebody else owns it.
   */
  async deleteDocument(title: string): Promise<void> {
    await this.openFolder('All Docs');
    await this.openDocumentMenu(title);
    await this.page.getByRole('menuitem', { name: 'Delete' }).click();

    const dialog = this.page.getByRole('dialog', { name: 'Delete document' });
    await expect(dialog).toContainText(`“${title}” will be`);

    const deleted = waitForPost(this.page, '/delete', '/leave');
    await dialog.getByRole('button', { name: 'Delete' }).click();
    const deletedResponse = await deleted;
    expect(deletedResponse.ok()).toBeTruthy();
  }

  /** Restores the document from its row menu in the Deleted folder. */
  async restoreDocument(title: string): Promise<void> {
    await this.openFolder('Deleted');
    await this.openDocumentMenu(title);

    const restored = waitForPost(this.page, '/restore');
    await this.page.getByRole('menuitem', { name: 'Restore' }).click();
    const restoredResponse = await restored;
    expect(restoredResponse.ok()).toBeTruthy();
  }

  /**
   * A document link of the open folder that says it is pinned, which the
   * row reads out after its title and share state.
   */
  pinnedDocument(title: string): Locator {
    return this.document(title)
      .and(this.list.getByRole('link', { name: /, pinned$/ }));
  }

  /** The topmost document of the open folder. */
  get firstDocument(): Locator {
    return this.list.getByRole('link').first();
  }

  /** Pins or unpins the document through its row menu. */
  async setPinned(title: string, pinned: boolean): Promise<void> {
    await this.openDocumentMenu(title);

    const saved = waitForPost(this.page, '/pin');
    await this.page
      .getByRole('menuitem', { name: pinned ? 'Pin' : 'Unpin' })
      .click();
    const savedResponse = await saved;
    expect(savedResponse.ok()).toBeTruthy();
  }

  /** Files the document in one of the user's folders through its menu. */
  async moveDocument(title: string, folder: string): Promise<void> {
    await this.openDocumentMenu(title);
    await this.page.getByRole('menuitem', { name: 'Move to' }).click();

    const moved = waitForPost(this.page, '/move');
    await this.page
      .getByRole('menuitem', { name: folder, exact: true })
      .click();
    const movedResponse = await moved;
    expect(movedResponse.ok()).toBeTruthy();
  }

  /** Makes a folder from the document's menu and files it there. */
  async moveDocumentToNewFolder(title: string, folder: string): Promise<void> {
    await this.openDocumentMenu(title);
    await this.page.getByRole('menuitem', { name: 'Move to' }).click();
    await this.page.getByRole('menuitem', { name: 'New folder' }).click();

    const dialog = this.page.getByRole('dialog', { name: 'New folder' });
    await dialog.getByLabel('Name').fill(folder);
    const moved = waitForPost(this.page, '/move');
    await dialog.getByRole('button', { name: 'Create folder' }).click();
    const movedResponse = await moved;
    expect(movedResponse.ok()).toBeTruthy();
  }

  /** Takes the document out of its folder through its menu. */
  async removeFromFolder(title: string): Promise<void> {
    await this.openDocumentMenu(title);
    await this.page.getByRole('menuitem', { name: 'Move to' }).click();

    const removed = waitForPost(this.page, '/move');
    await this.page
      .getByRole('menuitem', { name: 'Remove from folder' })
      .click();
    const removedResponse = await removed;
    expect(removedResponse.ok()).toBeTruthy();
  }

  /** The options button of a document's row, which shows on hover. */
  documentMenuTrigger(title: string): Locator {
    return this.documentRow(title)
      .getByRole('button', { name: 'Item options' });
  }

  /** The documents of the open folder, below the switch. */
  private get list(): Locator {
    return this.page.locator('nav ul[aria-label]');
  }

  /**
   * The row wrapping a document's title together with its menu: the
   * innermost `div` of the list holding both, which comes last in
   * document order.
   */
  private documentRow(title: string): Locator {
    return this.list
      .locator('div')
      .filter({ has: this.page.getByText(title, { exact: true }) })
      .filter({ has: this.page.getByRole('button', { name: 'Item options' }) })
      .last();
  }

  private async openDocumentMenu(title: string): Promise<void> {
    await this.list.getByText(title, { exact: true }).hover();
    await this.documentMenuTrigger(title).click();
  }
}
