import { expect, test } from '../fixtures/test';
import { createPng, expectLoaded, images, pasteImage } from '../utils/images';
import { Sidebar } from '../fixtures/app/sidebar';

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

  test('an image is only served to people who may open the document', async ({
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

    const shareUrl = await userA.sharePanel.share();
    await userB.document.open(shareUrl);
    await expectLoaded(images(userB.page));

    await userA.sharePanel.unshare();
    const revoked = await userB.page.request.get(src!);
    expect(revoked.status()).toBe(404);
  });
});

test.describe('deletion', () => {
  test('a deleted document moves to Deleted and back on restore', async ({
    userA,
  }) => {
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

    // It opens read-only from Deleted, with the notice on top, and the
    // tab keeps its folder in the URL.
    await userA.sidebar.document(heading).click();
    await expect(userA.page).toHaveURL(`${url}?folder=deleted`);
    await expect(userA.document.deletedNotice).toBeVisible();
    await expect(userA.document.content).toHaveAttribute('contenteditable', 'false');
    await expect(userA.document.content).toContainText(heading);

    // It stays that way after a reload, and so does the folder.
    await userA.page.reload();
    await expect(userA.document.deletedNotice).toBeVisible();
    await expect(userA.sidebar.document(heading)).toBeVisible();

    await userA.sidebar.restoreDocument(heading);

    await expect(userA.sidebar.document(heading)).toBeHidden();
    await userA.sidebar.openFolder('All Docs');
    await expect(userA.sidebar.document(heading)).toBeVisible();
    await expect(userA.document.deletedNotice).toBeHidden();
    await expect(userA.document.editor).toContainText(heading);

    // Edits after the restore are stored again.
    await userA.document.appendLinesAfter(heading, 'Written after the restore.');
    await expect(async () => {
      await userA.page.reload();
      await expect(userA.document.editor)
        .toContainText('Written after the restore.', { timeout: 3000 });
    }).toPass({ timeout: 15_000 });
  });

  test('deleting a shared document unshares it', async ({ userA, userB }) => {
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

    // Restoring brings it back private: still no access for User B.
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
    const otherTab = new Sidebar(await userA.page.context().newPage());
    await otherTab.page.goto(url);
    await otherTab.openFolder('All Docs');

    await userA.page.reload();
    await expect(userA.sidebar.folderSwitch).toHaveText(/^Shared with you/);
    await otherTab.page.reload();
    await expect(otherTab.folderSwitch).toHaveText(/^All Docs/);
  });

  test('a new document lands in the folder the tab shows', async ({
    userA,
  }) => {
    const url = await userA.document.create();
    const folder = `Folder ${Date.now()}`;
    await userA.sidebar.createFolder(folder);

    // A tab opened without a folder takes the one last picked into its
    // URL, then picks All Docs, which the cookie keeps from now on.
    const otherTab = new Sidebar(await userA.page.context().newPage());
    await otherTab.page.goto(url);
    await expect(otherTab.page).toHaveURL(new RegExp(`^${url}\\?folder=`));
    await expect(otherTab.folderSwitch).toHaveText(new RegExp(`^${folder}`));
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

    // Deleting the folder keeps the document, back in All Docs, which
    // the tab and the next one opened without a folder list, though the
    // cookie held the folder.
    await otherTab.openFolder(folder);
    await userA.sidebar.deleteFolder(folder);
    await expect(userA.page).toHaveURL(/\?folder=all$/);
    await expect(userA.sidebar.document(heading)).toBeVisible();
    // The switch no longer lists it, though this tab created it.
    await userA.sidebar.folderSwitch.click();
    await expect(userA.page.getByRole('option', { name: /^All Docs/ }))
      .toBeVisible();
    await expect(
      userA.page.getByRole('option', { name: new RegExp(`^${folder}`) }),
    ).toHaveCount(0);
    await userA.page.keyboard.press('Escape');
    const nextTab = new Sidebar(await userA.page.context().newPage());
    await nextTab.page.goto(url);
    await expect(nextTab.page).toHaveURL(`${url}?folder=all`);
  });

  test('a moved document leaves its folder for the one picked', async ({
    userA,
  }) => {
    await userA.document.create();
    const title = `Moved doc ${Date.now()}`;
    await userA.document.typeLines(title);
    const first = `First ${Date.now()}`;
    const second = `Second ${Date.now()}`;
    await userA.sidebar.createFolder(second);
    await userA.sidebar.createFolder(first);

    await userA.sidebar.openFolder('All Docs');
    await userA.sidebar.moveDocument(title, first);
    await userA.sidebar.openFolder(first);
    await expect(userA.sidebar.document(title)).toBeVisible();

    // It leaves the folder straight away, and for good.
    await userA.sidebar.moveDocument(title, second);
    await expect(userA.sidebar.document(title)).toHaveCount(0);
    await userA.page.reload();
    await expect(userA.sidebar.folderSwitch)
      .toHaveText(new RegExp(`^${first}`));
    await expect(userA.sidebar.document(title)).toHaveCount(0);
    await userA.sidebar.openFolder(second);
    await expect(userA.sidebar.document(title)).toBeVisible();

    // Taken out of its folder, it is only under All Docs.
    await userA.sidebar.removeFromFolder(title);
    await expect(userA.sidebar.document(title)).toHaveCount(0);
    await userA.sidebar.openFolder('All Docs');
    await expect(userA.sidebar.document(title)).toBeVisible();
  });
});

test.describe('pinning', () => {
  test('a pin moves the document to the top for its user only', async ({
    userA,
    userB,
  }) => {
    await userA.document.create();
    const shared = `Pinned doc ${Date.now()}`;
    await userA.document.typeLines(shared);
    const shareUrl = await userA.sharePanel.share();
    // The title is stored behind the live server's debounce, and the next
    // document is a fresh page load that lists what is stored.
    await expect(async () => {
      await userA.page.reload();
      await expect(userA.sidebar.document(shared))
        .toBeVisible({ timeout: 3000 });
    }).toPass();
    await userA.document.create();
    const newer = `Newer doc ${Date.now()}`;
    await userA.document.typeLines(newer);
    await expect(userA.sidebar.firstDocument).toContainText(newer);

    await userA.sidebar.setPinned(shared, true);

    await expect(userA.sidebar.pinnedDocument(shared)).toBeVisible();
    await expect(userA.sidebar.firstDocument).toContainText(shared);

    // The pin is stored, and only for the user who set it.
    await userA.page.reload();
    await expect(userA.sidebar.pinnedDocument(shared)).toBeVisible();
    await expect(userA.sidebar.firstDocument).toContainText(shared);

    await userB.document.open(shareUrl);
    await expect(userB.sidebar.document(shared)).toBeVisible();
    await expect(userB.sidebar.pinnedDocument(shared)).toHaveCount(0);

    // Pinned in Shared with you, it is pinned in All Docs as well.
    await userB.sidebar.openFolder('Shared with you');
    await userB.sidebar.setPinned(shared, true);
    await expect(userB.sidebar.pinnedDocument(shared)).toBeVisible();
    await userB.sidebar.openFolder('All Docs');
    await expect(userB.sidebar.pinnedDocument(shared)).toBeVisible();

    // Unpinning it again leaves the other user's pin alone.
    await userB.sidebar.setPinned(shared, false);
    await expect(userB.sidebar.pinnedDocument(shared)).toHaveCount(0);
    await userA.page.reload();
    await expect(userA.sidebar.pinnedDocument(shared)).toBeVisible();

    // Unpinned, it goes back below the document edited after it.
    await userA.sidebar.setPinned(shared, false);
    await expect(userA.sidebar.pinnedDocument(shared)).toHaveCount(0);
    await expect(userA.sidebar.firstDocument).toContainText(newer);
    await userA.page.reload();
    await expect(userA.sidebar.firstDocument).toContainText(newer);
  });
});
