import { expect, test } from '../fixtures/test';
import { createPng, expectLoaded, images, pasteImage } from '../utils/images';
import { Sidebar } from '../fixtures/app/sidebar';
import type { AppUser } from '../fixtures/app-user';
import { waitForPost } from '../fixtures/app/wait-for-post';

test.describe('documents', () => {
  test('a new document keeps its content across a reload', async ({ user }) => {
    await user.document.create();

    const heading = `My e2e document ${Date.now()}`;
    await user.document.typeLines(heading, 'Hello from Playwright.');

    await expect(user.document.editor).toContainText(heading);
    await expect(user.sidebar.document(heading)).toBeVisible();

    // Typing reaches the live server over the websocket, so the very last
    // keystrokes can still be in flight on the first reload — reload again
    // rather than flake.
    await expect(async () => {
      await user.page.reload();
      await expect(user.document.editor)
        .toContainText('Hello from Playwright.', { timeout: 3000 });
    }).toPass();

    await expect(user.document.editor).toContainText(heading);
    // Still listed after a fresh load, now from the document list.
    await expect(user.sidebar.document(heading)).toBeVisible();
  });
});

test.describe('images', () => {
  test('a pasted image is stored and stays across a reload', async ({
    userA,
  }) => {
    await userA.document.create();
    await userA.document.typeLines(`Image doc ${Date.now()}`, 'Above the image.');

    await pasteImage(userA.document.editor, await createPng(800, 400));

    const image = images(userA.page);
    await expect(image).toHaveCount(1);
    await expect(image).toHaveAttribute('src', /^\/doc\/[0-9a-f-]+\/assets\//);
    await expect(image).toHaveAttribute('width', '800');
    await expectLoaded(image);

    await expect(async () => {
      await userA.page.reload();
      await expect(images(userA.page)).toHaveCount(1, { timeout: 3000 });
    }).toPass();
    await expectLoaded(images(userA.page));
  });
});

test.describe('sharing', () => {
  test('edits from an invited user reach the owner live', async ({
    userA,
    userB,
  }) => {
    await userA.document.create();
    const heading = `Shared doc ${Date.now()}`;
    await userA.document.typeLines(heading, 'Written by User A.');

    const shareUrl = await userA.sharePanel.share();
    await userA.sharePanel.setLinkAccess('Can edit');

    await userB.document.open(shareUrl);
    await expect(userB.document.editor).toContainText('Written by User A.');
    await expect(userB.sidebar.document(heading)).toBeVisible();

    await userB.document.appendLinesAfter('Written by User A.', 'Written by User B.');

    await expect(userA.document.editor)
      .toContainText('Written by User B.', { timeout: 10_000 });
  });

  test('unsharing revokes the access of the other user immediately', async ({
    userA,
    userB,
  }) => {
    await userA.document.create();

    const heading = `Revoked doc ${Date.now()}`;
    await userA.document.typeLines(heading);

    const shareUrl = await userA.sharePanel.share();

    await userB.document.open(shareUrl);
    await expect(userB.document.content).toContainText(heading);

    await userA.sharePanel.unshare();

    // No reload: the live server closes User B's connection and the client
    // revalidates into the permission denied screen.
    await expect(
      userB.page.getByRole('heading', { name: 'Permission Denied' }),
    ).toBeVisible({ timeout: 10_000 });
    await expect(userB.document.content).toBeHidden();
  });

  test('granting editing reaches the other user immediately', async ({
    userA,
    userB,
  }) => {
    await userA.document.create();

    const heading = `Upgraded doc ${Date.now()}`;
    await userA.document.typeLines(heading);

    const shareUrl = await userA.sharePanel.share();

    // The link starts out only allowing viewing.
    await userB.document.open(shareUrl);
    await expect(userB.document.content).toContainText(heading);
    await expect(userB.document.editor).toBeHidden();

    await userA.sharePanel.setLinkAccess('Can edit');

    // No reload: the live server closes User B's connection and the client
    // revalidates into an editor that may write.
    await expect(userB.document.editor).toBeVisible({ timeout: 10_000 });

    await userB.document.appendLinesAfter(heading, 'Written by User B.');
    await expect(userA.document.editor)
      .toContainText('Written by User B.', { timeout: 10_000 });
  });

  test('an image is not served to somebody who cannot open the document', async ({
    userA,
    userB,
  }) => {
    await userA.document.create();
    await userA.document.typeLines(`Private image ${Date.now()}`);
    await pasteImage(userA.document.editor, await createPng(50, 50));

    const src = await images(userA.page).getAttribute('src');
    expect(src).toMatch(/^\/doc\/[0-9a-f-]+\/assets\//);

    const denied = await userB.page.request.get(src!);
    expect(denied.status()).toBe(404);
  });

  test('unsharing stops serving an image to the other user', async ({
    userA,
    userB,
  }) => {
    await userA.document.create();
    await userA.document.typeLines(`Unshared image ${Date.now()}`);
    await pasteImage(userA.document.editor, await createPng(50, 50));
    const src = await images(userA.page).getAttribute('src');

    const shareUrl = await userA.sharePanel.share();
    await userB.document.open(shareUrl);
    await expectLoaded(images(userB.page));

    await userA.sharePanel.unshare();
    const revoked = await userB.page.request.get(src!);
    expect(revoked.status()).toBe(404);
  });
});

test.describe('deletion', () => {
  test('a deleted document moves to Deleted', async ({ userA }) => {
    const url = await userA.document.create();
    const heading = `Deleted doc ${Date.now()}`;
    await userA.document.typeLines(heading);
    await expect(userA.sidebar.document(heading)).toBeVisible();

    await userA.sidebar.deleteDocument(heading);

    // It was the only document, so the start page opens a new one.
    await expect(userA.page).not.toHaveURL(url);
    await expect(userA.sidebar.document(heading)).toBeHidden();
    await userA.sidebar.openFolder('Deleted');
    await expect(userA.sidebar.document(heading)).toBeVisible();
  });

  test('a deleted document opens read-only from Deleted', async ({
    userA,
  }) => {
    const url = await userA.document.create();
    const heading = `Read-only doc ${Date.now()}`;
    await userA.document.typeLines(heading);
    await userA.sidebar.deleteDocument(heading);

    await userA.sidebar.openFolder('Deleted');
    await userA.sidebar.document(heading).click();

    // The notice sits on top, and the tab keeps its folder in the URL.
    await expect(userA.page).toHaveURL(`${url}?folder=deleted`);
    await expect(userA.document.deletedNotice).toBeVisible();
    await expect(userA.document.content)
      .toHaveAttribute('contenteditable', 'false');
    await expect(userA.document.content).toContainText(heading);

    // It stays that way after a reload, and so does the folder.
    await userA.page.reload();
    await expect(userA.document.deletedNotice).toBeVisible();
    await expect(userA.sidebar.document(heading)).toBeVisible();
  });

  test('a restored document is back in All Docs and stores edits again', async ({
    userA,
  }) => {
    await userA.document.create();
    const heading = `Restored doc ${Date.now()}`;
    await userA.document.typeLines(heading);
    await userA.sidebar.deleteDocument(heading);
    await userA.sidebar.openFolder('Deleted');
    await userA.sidebar.document(heading).click();
    await expect(userA.document.deletedNotice).toBeVisible();

    await userA.sidebar.restoreDocument(heading);

    await expect(userA.sidebar.document(heading)).toBeHidden();
    await userA.sidebar.openFolder('All Docs');
    await expect(userA.sidebar.document(heading)).toBeVisible();
    await expect(userA.document.deletedNotice).toBeHidden();
    await expect(userA.document.editor).toContainText(heading);

    await userA.document.appendLinesAfter(heading, 'Written after the restore.');
    await expect(async () => {
      await userA.page.reload();
      await expect(userA.document.editor)
        .toContainText('Written after the restore.', { timeout: 3000 });
    }).toPass({ timeout: 15_000 });
  });

  test('deleting a shared document takes it away from the other user', async ({
    userA,
    userB,
  }) => {
    await userA.document.create();
    const heading = `Shared then deleted ${Date.now()}`;
    await userA.document.typeLines(heading);
    const shareUrl = await userA.sharePanel.share();
    await userB.document.open(shareUrl);
    await expect(userB.document.content).toContainText(heading);

    await userA.sidebar.deleteDocument(heading);

    // User B is disconnected and the document is gone for them.
    await expect(userB.document.content).toBeHidden({ timeout: 10_000 });
    await expect(userB.sidebar.document(heading)).toBeHidden();
    await userB.page.goto(shareUrl);
    await expect(
      userB.page.getByRole('heading', { name: 'Not Found' }),
    ).toBeVisible();
  });

  test('a restored shared document comes back private', async ({
    userA,
    userB,
  }) => {
    await userA.document.create();
    const heading = `Shared then restored ${Date.now()}`;
    await userA.document.typeLines(heading);
    const shareUrl = await userA.sharePanel.share();
    await userB.document.open(shareUrl);
    await expect(userB.document.content).toContainText(heading);

    await userA.sidebar.deleteDocument(heading);
    await userA.sidebar.restoreDocument(heading);

    await userB.page.goto(shareUrl);
    await expect(
      userB.page.getByRole('heading', { name: 'Permission Denied' }),
    ).toBeVisible();
    await userB.sidebar.openFolder('Deleted');
    await expect(userB.sidebar.document(heading)).toHaveCount(0);
  });
});

test.describe('folders', () => {
  test('each tab keeps its folder through a reload', async ({ userA }) => {
    const url = await userA.document.create();
    await userA.sidebar.openFolder('Shared with you');
    await expect(userA.page).toHaveURL(`${url}?folder=shared`);

    // Another tab picks All Docs, which is what the cookie keeps now.
    const otherTab = await openTab(userA, url);
    await otherTab.openFolder('All Docs');

    await userA.page.reload();
    await expect(userA.sidebar.folderSwitch).toHaveText(/^Shared with you/);
    await otherTab.page.reload();
    await expect(otherTab.folderSwitch).toHaveText(/^All Docs/);
  });

  test('a new tab opens the folder picked last', async ({ userA }) => {
    const url = await userA.document.create();
    const folder = `Folder ${Date.now()}`;
    await userA.sidebar.createFolder(folder);

    const otherTab = await openTab(userA, url);

    await expect(otherTab.page).toHaveURL(new RegExp(`^${url}\\?folder=`));
    await expect(otherTab.folderSwitch).toHaveText(new RegExp(`^${folder}`));
  });

  test('a new document lands in the folder the tab shows', async ({
    userA,
  }) => {
    const url = await userA.document.create();
    const folder = `Folder ${Date.now()}`;
    await userA.sidebar.createFolder(folder);
    // Another tab picks All Docs, which the cookie keeps from now on.
    const otherTab = await openTab(userA, url);
    await otherTab.openFolder('All Docs');

    // The first tab still shows the folder, so that is where it files.
    await userA.sidebar.createDocument();
    await userA.document.waitForSynced();
    const heading = `In a folder ${Date.now()}`;
    await userA.document.typeLines(heading);

    await expect(userA.sidebar.folderSwitch)
      .toHaveText(new RegExp(`^${folder}`));
    await expect(userA.sidebar.document(heading)).toBeVisible();
    // It is under All Docs as well.
    await expect(async () => {
      await otherTab.page.reload();
      await expect(otherTab.document(heading))
        .toBeVisible({ timeout: 3000 });
    }).toPass();
  });

  test('a document moves into the folder picked', async ({ userA }) => {
    await userA.document.create();
    const title = `Moved doc ${Date.now()}`;
    await userA.document.typeLines(title);
    await reloadUntilListed(userA, title);
    const folder = `Folder ${Date.now()}`;
    await userA.sidebar.createFolder(folder);
    await userA.sidebar.openFolder('All Docs');

    await userA.sidebar.moveDocument(title, folder);

    await userA.sidebar.openFolder(folder);
    await expect(userA.sidebar.document(title)).toBeVisible();
  });

  test('switching to a folder opens its latest document', async ({
    userA,
  }) => {
    const { url, folder } = await createDocumentInFolder(userA);
    await userA.sidebar.openFolder('All Docs');
    const otherUrl = await userA.document.create();
    expect(otherUrl).not.toBe(url);

    await userA.sidebar.openFolder(folder);

    await expect(userA.page).toHaveURL(new RegExp(`^${url}\\?folder=`));
  });

  test('switching from Deleted to All Docs leaves the deleted document', async ({
    userA,
  }) => {
    const url = await userA.document.create();
    await userA.document.create();
    const deleted = `Deleted doc ${Date.now()}`;
    await userA.document.typeLines(deleted);
    await userA.sidebar.deleteDocument(deleted);
    await userA.sidebar.openFolder('Deleted');
    await expect(userA.document.deletedNotice).toBeVisible();

    await userA.sidebar.openFolder('All Docs');

    await expect(userA.page).toHaveURL(`${url}?folder=all`);
    await expect(userA.document.deletedNotice).toBeHidden();
  });

  test('a document moves into a new folder made from its menu', async ({
    userA,
  }) => {
    const { title, folder } = await createDocumentInFolder(userA);
    const next = `New ${Date.now()}`;

    await userA.sidebar.moveDocumentToNewFolder(title, next);

    // The tab stays in the folder the document left.
    await expect(userA.sidebar.document(title)).toHaveCount(0);
    await expect(userA.sidebar.folderSwitch)
      .toHaveText(new RegExp(`^${folder}`));
    await expect(userA.page.getByRole('dialog', { name: /^Moved to “New/ }))
      .toBeVisible();
    await userA.sidebar.openFolder(next);
    await expect(userA.sidebar.document(title)).toBeVisible();
  });

  test('a document moved on leaves its old folder for good', async ({
    userA,
  }) => {
    const { title, folder } = await createDocumentInFolder(userA);
    const next = `Next ${Date.now()}`;
    await userA.sidebar.createFolder(next);
    await userA.sidebar.openFolder(folder);

    await userA.sidebar.moveDocument(title, next);

    await expect(userA.sidebar.document(title)).toHaveCount(0);
    await userA.page.reload();
    await expect(userA.sidebar.folderSwitch)
      .toHaveText(new RegExp(`^${folder}`));
    await expect(userA.sidebar.document(title)).toHaveCount(0);
    await userA.sidebar.openFolder(next);
    await expect(userA.sidebar.document(title)).toBeVisible();
  });

  test('undo in the toast brings a moved document back', async ({
    userA,
  }) => {
    const { title, folder } = await createDocumentInFolder(userA);
    const next = `Next ${Date.now()}`;
    await userA.sidebar.createFolder(next);
    await userA.sidebar.openFolder(folder);
    await userA.sidebar.moveDocument(title, next);
    await expect(userA.sidebar.document(title)).toHaveCount(0);

    const toast = userA.page.getByRole('dialog', { name: /^Moved to “Next/ });
    const undone = waitForPost(userA.page, '/move');
    await toast.getByRole('button', { name: 'Undo' }).click();

    await expect(userA.sidebar.document(title)).toBeVisible();
    expect((await undone).ok()).toBeTruthy();
    await expect(toast).toBeHidden();
    await userA.page.reload();
    await expect(userA.sidebar.document(title)).toBeVisible();
  });

  test('a document taken out of its folder is only under All Docs', async ({
    userA,
  }) => {
    const { title } = await createDocumentInFolder(userA);

    await userA.sidebar.removeFromFolder(title);

    await expect(userA.sidebar.document(title)).toHaveCount(0);
    await userA.sidebar.openFolder('All Docs');
    await expect(userA.sidebar.document(title)).toBeVisible();
  });

  test('deleting a folder moves its documents to Deleted', async ({
    userA,
  }) => {
    const { url, title, folder } = await createDocumentInFolder(userA);

    await userA.sidebar.deleteFolder(folder);

    // The open document went with it, so the start page opens a new one.
    await expect(userA.page).toHaveURL(/\/doc\/[^?]+\?folder=all$/);
    expect(userA.page.url()).not.toBe(`${url}?folder=all`);
    await expect(userA.sidebar.document(title)).toHaveCount(0);
    await userA.sidebar.openFolder('Deleted');
    await expect(userA.sidebar.document(title)).toBeVisible();
  });

  test('a deleted folder is gone from the switch and from new tabs', async ({
    userA,
  }) => {
    const url = await userA.document.create();
    const folder = `Folder ${Date.now()}`;
    await userA.sidebar.createFolder(folder);

    await userA.sidebar.deleteFolder(folder);

    // The switch no longer lists it, though this tab created it.
    await userA.sidebar.folderSwitch.click();
    await expect(userA.page.getByRole('option', { name: /^All Docs/ }))
      .toBeVisible();
    await expect(
      userA.page.getByRole('option', { name: new RegExp(`^${folder}`) }),
    ).toHaveCount(0);
    await userA.page.keyboard.press('Escape');
    const nextTab = await openTab(userA, url);
    await expect(nextTab.page).toHaveURL(`${url}?folder=all`);
  });

  test('a free account past its folders is offered the upgrade', async ({
    userA,
  }) => {
    await userA.document.create();
    await userA.sidebar.createFolder(`First ${Date.now()}`);
    await userA.sidebar.createFolder(`Second ${Date.now()}`);

    await userA.sidebar.folderSwitch.click();
    await userA.page.getByRole('option', { name: 'New folder Pro' }).click();

    const dialog = userA.page.getByRole('dialog', { name: 'Upgrade to Pro' });
    await expect(dialog.getByRole('heading', { name: 'Need more folders?' }))
      .toBeVisible();
    await expect(dialog.getByRole('link', { name: 'Upgrade to Pro' }))
      .toHaveAttribute('href', /\/checkout$/);
  });
});

test.describe('folder sharing', () => {
  test('somebody invited to a folder opens it and edits its document', async ({
    proUser,
    userB,
  }) => {
    const { title, folder } = await shareFolder(proUser, userB);

    await expect(userB.sidebar.folderSwitch)
      .toHaveText(new RegExp(`^${folder}`));
    await expect(userB.sidebar.document(title)).toBeVisible();

    await userB.document.appendLinesAfter(title, 'Written by User B.');

    await expect(proUser.document.editor)
      .toContainText('Written by User B.', { timeout: 10_000 });
  });

  test('a member taken out of a folder loses its documents at once', async ({
    proUser,
    userB,
  }) => {
    const { title, folder } = await shareFolder(proUser, userB);
    await expect(userB.document.content).toContainText(title);

    await proUser.shareFolderDialog.open(folder);
    await proUser.shareFolderDialog.removeMember(userB.email!);

    // No reload: the live server closes User B's connection and the client
    // revalidates into the permission denied screen.
    await expect(
      userB.page.getByRole('heading', { name: 'Permission Denied' }),
    ).toBeVisible({ timeout: 10_000 });
    await expect(userB.document.content).toBeHidden();
  });
});

test.describe('pinning', () => {
  test('a pinned document moves to the top and stays there', async ({
    userA,
  }) => {
    const { older } = await createTwoDocuments(userA);

    await userA.sidebar.setPinned(older, true);

    await expect(userA.sidebar.pinnedDocument(older)).toBeVisible();
    await expect(userA.sidebar.firstDocument).toContainText(older);
    await userA.page.reload();
    await expect(userA.sidebar.pinnedDocument(older)).toBeVisible();
    await expect(userA.sidebar.firstDocument).toContainText(older);
  });

  test('an unpinned document goes back below the one edited after it', async ({
    userA,
  }) => {
    const { older, newer } = await createTwoDocuments(userA);
    await userA.sidebar.setPinned(older, true);

    await userA.sidebar.setPinned(older, false);

    await expect(userA.sidebar.pinnedDocument(older)).toHaveCount(0);
    await expect(userA.sidebar.firstDocument).toContainText(newer);
    await userA.page.reload();
    await expect(userA.sidebar.firstDocument).toContainText(newer);
  });

  test('a pin is only for the user who set it', async ({ userA, userB }) => {
    const { title, shareUrl } = await createSharedDocument(userA);
    await userA.sidebar.setPinned(title, true);

    await userB.document.open(shareUrl);
    await expect(userB.sidebar.document(title)).toBeVisible();
    await expect(userB.sidebar.pinnedDocument(title)).toHaveCount(0);

    // Pinning and unpinning it leaves the other user's pin alone.
    await userB.sidebar.setPinned(title, true);
    await userB.sidebar.setPinned(title, false);
    await userA.page.reload();
    await expect(userA.sidebar.pinnedDocument(title)).toBeVisible();
  });

  test('a document pinned in Shared with you is pinned in All Docs', async ({
    userA,
    userB,
  }) => {
    const { title, shareUrl } = await createSharedDocument(userA);
    await userB.document.open(shareUrl);
    await userB.sidebar.openFolder('Shared with you');

    await userB.sidebar.setPinned(title, true);

    await expect(userB.sidebar.pinnedDocument(title)).toBeVisible();
    await userB.sidebar.openFolder('All Docs');
    await expect(userB.sidebar.pinnedDocument(title)).toBeVisible();
  });
});

/** Opens the URL in another tab of the user, which comes without a folder. */
async function openTab(user: AppUser, url: string): Promise<Sidebar> {
  const tab = new Sidebar(await user.page.context().newPage());
  await tab.page.goto(url);

  return tab;
}

/**
 * Creates a document and moves it into a new folder, which the sidebar
 * then lists. Other folders list what is stored, so the title has to be
 * stored before the document is moved.
 */
async function createDocumentInFolder(user: AppUser) {
  const url = await user.document.create();
  const title = `Filed doc ${Date.now()}`;
  await user.document.typeLines(title);
  await reloadUntilListed(user, title);
  const folder = `Folder ${Date.now()}`;
  await user.sidebar.createFolder(folder);
  await user.sidebar.openFolder('All Docs');
  await user.sidebar.moveDocument(title, folder);
  await user.sidebar.openFolder(folder);
  await expect(user.sidebar.document(title)).toBeVisible();

  return { url, title, folder };
}

/**
 * The title is stored behind the live server's debounce, and the next
 * page load lists what is stored, so this reloads until it is listed.
 */
async function reloadUntilListed(user: AppUser, title: string) {
  await expect(async () => {
    await user.page.reload();
    await expect(user.sidebar.document(title)).toBeVisible({ timeout: 3000 });
  }).toPass();
}

/**
 * Files a document in a new folder, invites the other user to it and has
 * them open the folder, which accepts the invite and opens the document.
 * Inviting needs the paid plan.
 */
async function shareFolder(owner: AppUser, invitee: AppUser) {
  const { title, folder } = await createDocumentInFolder(owner);
  const folderId = new URL(owner.page.url()).searchParams.get('folder');

  await owner.shareFolderDialog.open(folder);
  await owner.shareFolderDialog.invite(invitee.email!);
  await owner.page.keyboard.press('Escape');

  await invitee.document.open(`/folder/${folderId}`);

  return { title, folder };
}

/** Creates two documents, the newer one listed on top. */
async function createTwoDocuments(user: AppUser) {
  await user.document.create();
  const older = `Older doc ${Date.now()}`;
  await user.document.typeLines(older);
  await reloadUntilListed(user, older);

  await user.document.create();
  const newer = `Newer doc ${Date.now()}`;
  await user.document.typeLines(newer);
  await expect(user.sidebar.firstDocument).toContainText(newer);

  return { older, newer };
}

/** Creates a document and shares its link, once its title is stored. */
async function createSharedDocument(user: AppUser) {
  await user.document.create();
  const title = `Pinned doc ${Date.now()}`;
  await user.document.typeLines(title);
  const shareUrl = await user.sharePanel.share();
  await reloadUntilListed(user, title);

  return { title, shareUrl };
}
