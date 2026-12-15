// @vitest-environment node

import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import sharp from 'sharp';
import {
  addImage,
  AddImageError,
  changeCollaboratorAccess,
  ChangeCollaboratorAccessError,
  changeLinkAccess,
  ChangeLinkAccessError,
  copyImage,
  CopyImageError,
  createDocument,
  getDocumentList,
  getDocumentNavigation,
  createFolder,
  removeFolderMember,
  removeFolderPerson,
  renameFolder,
  deleteFolder,
  acceptFolderInvite,
  getFolderDocumentId,
  inviteToFolder,
  listFolderPeople,
  isInSharedFolder,
  leaveSharedFolders,
  getSharedDocumentList,
  getLatestDocumentId,
  getRecentDocument,
  getFolderSwitchDocumentId,
  CreateDocumentError,
  CreateFolderError,
  deleteDocument,
  DeleteDocumentError,
  getLiveAccess,
  inviteCollaborator,
  InviteError,
  leaveDocument,
  LeaveDocumentError,
  moveDocument,
  MoveDocumentError,
  listInvitedCollaborators,
  openAsset,
  OpenAssetError,
  openDocument,
  OpenDocumentError,
  pinDocument,
  PinDocumentError,
  purgeDeletedDocuments,
  removeCollaborator,
  RemoveCollaboratorError,
  reportDocument,
  ReportDocumentError,
  restoreDocument,
  shareDocument,
  ShareDocumentError,
  signAssetUrl,
  unpinDocument,
} from './document';
import {
  DOCUMENT_INVITE_LIMIT,
  DOCUMENT_REPORT_LIMIT,
  type DocumentCollaboratorSource,
  type DocumentLinkAccess,
} from '~/constants/document';
import type { Config } from '~/config';
import { EmailTemplate } from '~/constants/email';
import {
  FREE_DOCUMENT_LIMIT,
  FREE_FOLDER_LIMIT,
} from '~/constants/subscription';
import { documentFixture } from '~/test/fixtures/document';
import { userFixture } from '~/test/fixtures/user';
import { createHeadlessEditorState } from '~/utils/headless';
import { $createTextNode, $getRoot } from 'lexical';
import { $createHeadingNode } from '@lexical/rich-text';
import { EDITOR_NODES } from '~/ui/editor/editor-nodes';
import { $createImageNode } from '~/ui/editor/nodes/image-node';

type CdnConfig = Config['storage']['cdn'];
const cdn = vi.hoisted(() => ({ config: undefined as CdnConfig }));
vi.mock('~/config', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/config')>();
  return {
    ...actual,
    getConfig: () => {
      const config = actual.getConfig();
      return { ...config, storage: { ...config.storage, cdn: cdn.config } };
    },
  };
});

const getDocumentForViewerMock = vi.fn();
const getDocumentMock = vi.fn();
const connectCollaboratorMock = vi.fn();
const acceptInviteMock = vi.fn();
const setDocumentLinkSharedMock = vi.fn();
const setDocumentLinkAccessMock = vi.fn();
const removeLinkCollaboratorsMock = vi.fn();
const softDeleteDocumentMock = vi.fn();
const softDeleteFolderDocumentsMock = vi.fn();
const restoreDocumentRowMock = vi.fn();
const countOwnedDocumentsMock = vi.fn();
const createDocumentRowMock = vi.fn();
const getDocumentIdsDeletedBeforeMock = vi.fn();
const getDocumentListMock = vi.fn();
const getSharedDocumentListMock = vi.fn();
const getDeletedDocumentListMock = vi.fn();
const countDocumentsMock = vi.fn();
const countFolderDocumentsMock = vi.fn().mockResolvedValue(new Map());
const hardDeleteDocumentsMock = vi.fn();
const getInvitedCollaboratorsMock = vi.fn();
const insertInviteMock = vi.fn();
const setCollaboratorAccessMock = vi.fn();
const deleteCollaboratorMock = vi.fn();
const removeViewerCollaboratorsMock = vi.fn();
const createDocumentAssetMock = vi.fn();
const getDocumentAssetMock = vi.fn();
const getDocumentAssetsMock = vi.fn();
const insertPinMock = vi.fn();
const deletePinMock = vi.fn();
const deleteDocumentPinsMock = vi.fn();
const setDocumentFolderMock = vi.fn();
const getOwnedDocumentMock = vi.fn();
const reassignFolderDocumentsMock = vi.fn();
const deleteFolderPinsMock = vi.fn();
const getFolderDocumentIdsMock = vi.fn();
vi.mock('~/repos/document', () => ({
  pinDocument: (...args: unknown[]) => insertPinMock(...args),
  unpinDocument: (...args: unknown[]) => deletePinMock(...args),
  deleteDocumentPins: (...args: unknown[]) =>
    deleteDocumentPinsMock(...args),
  countOwnedDocuments: (...args: unknown[]) => countOwnedDocumentsMock(...args),
  createDocument: (...args: unknown[]) => createDocumentRowMock(...args),
  getDocumentForViewer: (...args: unknown[]) =>
    getDocumentForViewerMock(...args),
  getDocument: (...args: unknown[]) => getDocumentMock(...args),
  connectCollaborator: (...args: unknown[]) => connectCollaboratorMock(...args),
  acceptInvite: (...args: unknown[]) => acceptInviteMock(...args),
  setDocumentLinkShared: (...args: unknown[]) =>
    setDocumentLinkSharedMock(...args),
  setDocumentLinkAccess: (...args: unknown[]) =>
    setDocumentLinkAccessMock(...args),
  setDocumentFolder: (...args: unknown[]) => setDocumentFolderMock(...args),
  getOwnedDocument: (...args: unknown[]) => getOwnedDocumentMock(...args),
  reassignFolderDocuments: (...args: unknown[]) =>
    reassignFolderDocumentsMock(...args),
  deleteFolderPins: (...args: unknown[]) => deleteFolderPinsMock(...args),
  getFolderDocumentIds: (...args: unknown[]) =>
    getFolderDocumentIdsMock(...args),
  removeLinkCollaborators: (...args: unknown[]) =>
    removeLinkCollaboratorsMock(...args),
  softDeleteDocument: (...args: unknown[]) => softDeleteDocumentMock(...args),
  softDeleteFolderDocuments: (...args: unknown[]) =>
    softDeleteFolderDocumentsMock(...args),
  restoreDocument: (...args: unknown[]) => restoreDocumentRowMock(...args),
  getDocumentIdsDeletedBefore: (...args: unknown[]) =>
    getDocumentIdsDeletedBeforeMock(...args),
  getDocumentList: (...args: unknown[]) => getDocumentListMock(...args),
  getSharedDocumentList: (...args: unknown[]) =>
    getSharedDocumentListMock(...args),
  getDeletedDocumentList: (...args: unknown[]) =>
    getDeletedDocumentListMock(...args),
  countDocuments: (...args: unknown[]) => countDocumentsMock(...args),
  countFolderDocuments: (...args: unknown[]) =>
    countFolderDocumentsMock(...args),
  hardDeleteDocuments: (...args: unknown[]) =>
    hardDeleteDocumentsMock(...args),
  getInvitedCollaborators: (...args: unknown[]) =>
    getInvitedCollaboratorsMock(...args),
  inviteCollaborator: (...args: unknown[]) => insertInviteMock(...args),
  setCollaboratorAccess: (...args: unknown[]) =>
    setCollaboratorAccessMock(...args),
  removeCollaborator: (...args: unknown[]) => deleteCollaboratorMock(...args),
  removeViewerCollaborators: (...args: unknown[]) =>
    removeViewerCollaboratorsMock(...args),
  createDocumentAsset: (...args: unknown[]) =>
    createDocumentAssetMock(...args),
  getDocumentAsset: (...args: unknown[]) => getDocumentAssetMock(...args),
  getDocumentAssets: (...args: unknown[]) => getDocumentAssetsMock(...args),
}));

const deleteObjectsMock = vi.fn();
const putObjectMock = vi.fn();
const copyObjectMock = vi.fn();
const getObjectStreamMock = vi.fn();
vi.mock('~/clients/storage', () => ({
  deleteObjects: (...args: unknown[]) => deleteObjectsMock(...args),
  copyObject: (...args: unknown[]) => copyObjectMock(...args),
  putObject: (...args: unknown[]) => putObjectMock(...args),
  getObjectStream: (...args: unknown[]) => getObjectStreamMock(...args),
}));

const getUserByEmailMock = vi.fn();
const getUserMock = vi.fn();
const getDeletedUserIdsMock = vi.fn().mockResolvedValue([]);
vi.mock('~/repos/user', () => ({
  getUserByEmail: (...args: unknown[]) => getUserByEmailMock(...args),
  getUser: (...args: unknown[]) => getUserMock(...args),
  getDeletedUserIds: (...args: unknown[]) => getDeletedUserIdsMock(...args),
}));

vi.mock('~/db', () => ({
  transaction: (run: (tx: string) => unknown) => run('tx'),
}));

const incrementDailyStatMock = vi.fn();
vi.mock('~/repos/daily-stat', () => ({
  incrementDailyStat: (...args: unknown[]) => incrementDailyStatMock(...args),
}));

const countDocumentReportsByUserMock = vi.fn();
const createDocumentReportMock = vi.fn();
vi.mock('~/repos/document-report', () => ({
  countDocumentReportsByUser: (...args: unknown[]) =>
    countDocumentReportsByUserMock(...args),
  createDocumentReport: (...args: unknown[]) =>
    createDocumentReportMock(...args),
}));

const countEmailLogsByUserMock = vi.fn();
const getUserFoldersMock = vi.fn().mockResolvedValue([]);
const getUserFolderMock = vi.fn();
const createFolderRowMock = vi.fn();
const countOwnFoldersMock = vi.fn().mockResolvedValue(0);
const renameFolderRowMock = vi.fn();
const deleteFolderRowMock = vi.fn();
const removeFolderMemberRowMock = vi.fn();
const getFolderMemberIdsMock = vi.fn().mockResolvedValue([]);
const getFolderPeopleMock = vi.fn();
const getFolderPersonMock = vi.fn();
const insertFolderInviteMock = vi.fn();
const acceptFolderInviteRowMock = vi.fn();
const deleteFolderInviteMock = vi.fn();
vi.mock('~/repos/folder', () => ({
  getFolderPeople: (...args: unknown[]) => getFolderPeopleMock(...args),
  getFolderPerson: (...args: unknown[]) => getFolderPersonMock(...args),
  insertFolderInvite: (...args: unknown[]) =>
    insertFolderInviteMock(...args),
  acceptFolderInvite: (...args: unknown[]) =>
    acceptFolderInviteRowMock(...args),
  deleteFolderInvite: (...args: unknown[]) =>
    deleteFolderInviteMock(...args),
  getFolderMemberIds: (...args: unknown[]) =>
    getFolderMemberIdsMock(...args),
  getUserFolder: (...args: unknown[]) => getUserFolderMock(...args),
  getUserFolders: (...args: unknown[]) => getUserFoldersMock(...args),
  createFolder: (...args: unknown[]) => createFolderRowMock(...args),
  countOwnFolders: (...args: unknown[]) => countOwnFoldersMock(...args),
  renameFolder: (...args: unknown[]) => renameFolderRowMock(...args),
  deleteFolder: (...args: unknown[]) => deleteFolderRowMock(...args),
  removeFolderMember: (...args: unknown[]) =>
    removeFolderMemberRowMock(...args),
}));

vi.mock('~/repos/email-log', () => ({
  countEmailLogsByUser: (...args: unknown[]) =>
    countEmailLogsByUserMock(...args),
}));

const queueEmailMock = vi.fn();
vi.mock('./email-templates', () => ({
  queueEmail: (...args: unknown[]) => queueEmailMock(...args),
}));

const closeDocumentConnectionsMock = vi.fn();
vi.mock('~/live/connections', () => ({
  closeDocumentConnections: (...args: unknown[]) =>
    closeDocumentConnectionsMock(...args),
}));

const otherUserId = 'e6d9c8f1-0000-4000-8000-000000000000';
const collaboratorId = 'a1b2c3d4-0000-4000-8000-000000000000';
const viewer = { id: userFixture.id, email: userFixture.email };

type Collaborator = {
  id: string;
  source: DocumentCollaboratorSource;
  userId: string | null;
  email: string | null;
  access: DocumentLinkAccess | null;
  acceptedAt: Date | null;
};

function viewerDocument(overrides?: Partial<{
  linkShared: boolean;
  linkAccess: DocumentLinkAccess;
  userId: string;
  folderId: string | null;
  deletedAt: Date | null;
  isFolderMember: boolean;
  collaborator: Collaborator | null;
}>) {
  return {
    id: documentFixture.id,
    title: documentFixture.title,
    folderId: null,
    linkShared: false,
    linkAccess: 'view' as DocumentLinkAccess,
    userId: userFixture.id,
    deletedAt: null,
    isFolderMember: false,
    collaborator: null,
    ...overrides,
  };
}

/** The viewer's row for a connection made through the link. */
function linkCollaborator(): Collaborator {
  return {
    id: collaboratorId,
    source: 'link',
    userId: viewer.id,
    email: null,
    access: null,
    acceptedAt: null,
  };
}

/**
 * The viewer's invite, pending until `accepted`; `linked` when the
 * address had an account at the time of the invite.
 */
function invite(
  access: DocumentLinkAccess,
  { accepted = false, linked = false }: {
    accepted?: boolean;
    linked?: boolean;
  } = {},
): Collaborator {
  return {
    id: collaboratorId,
    source: 'invite',
    userId: linked || accepted ? viewer.id : null,
    email: viewer.email,
    access,
    acceptedAt: accepted ? new Date() : null,
  };
}

/** A document somebody else owns, open to anyone through the link. */
function linkDocument(linkAccess: DocumentLinkAccess) {
  return viewerDocument({ userId: otherUserId, linkShared: true, linkAccess });
}

const documentId = documentFixture.id;

async function createPng(width: number, height: number) {
  const data = await sharp({
    create: { width, height, channels: 3, background: '#39f' },
  }).png().toBuffer();

  return new File([new Uint8Array(data)], 'image.png', { type: 'image/png' });
}

beforeEach(() => {
  vi.clearAllMocks();
  cdn.config = undefined;
});

describe('openDocument', () => {
  it('returns not found for an unknown document', async () => {
    getDocumentForViewerMock.mockResolvedValue(undefined);

    const [error] = await openDocument(documentFixture.id, viewer);

    expect(error).toBe(OpenDocumentError.NotFound);
  });

  it('opens a deleted document for its owner, marked as deleted', async () => {
    getDocumentForViewerMock.mockResolvedValue(
      viewerDocument({ deletedAt: new Date() }),
    );

    const [error, document] = await openDocument(
      documentFixture.id,
      viewer,
    );

    expect(error).toBeNull();
    expect(document).toMatchObject({ isOwner: true, deleted: true });
  });

  it('returns not found for a document of a deleted account', async () => {
    getDocumentForViewerMock.mockResolvedValue(viewerDocument({
      userId: otherUserId,
      linkShared: true,
      collaborator: linkCollaborator(),
    }));
    getUserMock.mockResolvedValueOnce({
      id: otherUserId,
      deletedAt: new Date(),
    });

    const [error] = await openDocument(documentFixture.id, viewer);

    expect(error).toBe(OpenDocumentError.NotFound);
  });

  it('returns not found for a deleted document to anybody else', async () => {
    getDocumentForViewerMock.mockResolvedValue(viewerDocument({
      userId: otherUserId,
      linkShared: true,
      collaborator: linkCollaborator(),
      deletedAt: new Date(),
    }));

    const [viewerError] = await openDocument(documentFixture.id, viewer);
    expect(viewerError).toBe(OpenDocumentError.NotFound);
    const [visitorError] = await openDocument(documentFixture.id);
    expect(visitorError).toBe(OpenDocumentError.NotFound);
    expect(connectCollaboratorMock).not.toHaveBeenCalled();
  });

  it('reads the document and the collaborator status in one query', async () => {
    getDocumentForViewerMock.mockResolvedValue(viewerDocument());

    await openDocument(documentFixture.id, viewer);

    expect(getDocumentForViewerMock).toHaveBeenCalledTimes(1);
    expect(getDocumentForViewerMock)
      .toHaveBeenCalledWith(documentFixture.id, viewer);
  });

  it('lets the owner open a private document', async () => {
    getDocumentForViewerMock.mockResolvedValue(viewerDocument());

    const [error, document] = await openDocument(
      documentFixture.id,
      viewer,
    );

    expect(error).toBeNull();
    expect(document).toStrictEqual({
      title: documentFixture.title,
      linkShared: false,
      linkAccess: 'view',
      isOwner: true,
      owners: [],
      deleted: false,
      readOnly: false,
      hasJoined: false,
      preview: null,
      assetUrls: {},
    });
    expect(connectCollaboratorMock).not.toHaveBeenCalled();
  });

  it('comes with a preview of what was last stored', async () => {
    getDocumentForViewerMock.mockResolvedValue(viewerDocument());
    getDocumentMock.mockResolvedValue({
      ...documentFixture,
      content: createHeadlessEditorState(() => {
        const heading = $createHeadingNode('h1');
        heading.append($createTextNode('Groceries'));
        $getRoot().clear().append(heading);
      }),
    });

    const [, document] = await openDocument(documentFixture.id, viewer);

    expect(getDocumentMock).toHaveBeenCalledWith(documentFixture.id);
    expect(document?.preview).toContain('Groceries</span></h1>');
  });

  it('previews the empty heading of a document nobody has written in', async () => {
    getDocumentForViewerMock.mockResolvedValue(viewerDocument());
    getDocumentMock.mockResolvedValue({ ...documentFixture, content: null });

    const [, document] = await openDocument(documentFixture.id, viewer);

    expect(document?.preview).toBe(
      '<h1 class="editor-heading-h1" dir="auto">'
      + '<br data-lexical-managed-linebreak="true"></h1>',
    );
  });

  it('points the preview\'s images at the CDN', async () => {
    cdn.config = { url: 'https://cdn.example', tokenKey: 'key' };
    const assetId = 'b3f1c2d4-0000-4000-8000-000000000000';
    const src = `/doc/${documentFixture.id}/assets/${assetId}`;
    getDocumentForViewerMock.mockResolvedValue(viewerDocument());
    getDocumentAssetsMock.mockResolvedValue([
      { id: assetId, documentId: documentFixture.id, storageKey: 'a.webp' },
    ]);
    getDocumentMock.mockResolvedValue({
      ...documentFixture,
      content: createHeadlessEditorState(() => {
        $getRoot().append($createImageNode({ src, width: 800, height: 600 }));
      }, EDITOR_NODES),
    });

    const [, document] = await openDocument(documentFixture.id, viewer);

    expect(getDocumentAssetsMock).toHaveBeenCalledWith([documentFixture.id]);
    expect(document?.preview).toMatch(
      /<img src="https:\/\/cdn\.example\/a\.webp\?token=HS256-/,
    );
    expect(document?.preview).toContain(`data-src="${src}"`);
    expect(document?.assetUrls[src]).toMatch(
      /^https:\/\/cdn\.example\/a\.webp\?token=HS256-/,
    );
  });

  it('hands out no URL for an image the content no longer shows', async () => {
    cdn.config = { url: 'https://cdn.example', tokenKey: 'key' };
    getDocumentForViewerMock.mockResolvedValue(viewerDocument());
    getDocumentAssetsMock.mockResolvedValue([{
      id: 'b3f1c2d4-0000-4000-8000-000000000000',
      documentId: documentFixture.id,
      storageKey: 'removed.webp',
    }]);
    getDocumentMock.mockResolvedValue({ ...documentFixture, content: null });

    const [, document] = await openDocument(documentFixture.id, viewer);

    expect(document?.assetUrls).toStrictEqual({});
  });

  it('opens read-only for a visitor a link only lets read', async () => {
    getDocumentForViewerMock.mockResolvedValue(
      viewerDocument({ userId: otherUserId, linkShared: true }),
    );

    const [, document] = await openDocument(documentFixture.id);

    expect(document?.readOnly).toBe(true);
  });

  it('opens editable for a visitor a link lets edit', async () => {
    getDocumentForViewerMock.mockResolvedValue(
      viewerDocument({
        userId: otherUserId,
        linkShared: true,
        linkAccess: 'edit',
      }),
    );

    const [, document] = await openDocument(documentFixture.id);

    expect(document?.readOnly).toBe(false);
  });

  it('denies a visitor access to a private document', async () => {
    getDocumentForViewerMock.mockResolvedValue(
      viewerDocument({ userId: otherUserId }),
    );

    const [error] = await openDocument(documentFixture.id, viewer);

    expect(error).toBe(OpenDocumentError.PermissionDenied);
  });

  it('denies an anonymous visitor access to a private document', async () => {
    getDocumentForViewerMock.mockResolvedValue(
      viewerDocument({ userId: otherUserId }),
    );

    const [error] = await openDocument(documentFixture.id);

    expect(error).toBe(OpenDocumentError.PermissionDenied);
  });

  it('connects a visitor on their first open of a shared document', async () => {
    getDocumentForViewerMock.mockResolvedValue(
      viewerDocument({ userId: otherUserId, linkShared: true }),
    );

    const [error, document] = await openDocument(
      documentFixture.id,
      viewer,
    );

    expect(error).toBeNull();
    expect(document?.hasJoined).toBe(true);
    expect(document?.isOwner).toBe(false);
    expect(connectCollaboratorMock).toHaveBeenCalledWith({
      documentId: documentFixture.id,
      userId: userFixture.id,
    });
  });

  it('names the account behind the document to an invited viewer', async () => {
    const ada = {
      id: otherUserId,
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      deletedAt: null,
    };
    getDocumentForViewerMock.mockResolvedValue(viewerDocument({
      userId: otherUserId,
      collaborator: invite('view', { accepted: true }),
    }));
    getUserMock.mockResolvedValueOnce(ada).mockResolvedValueOnce(ada);

    const [, document] = await openDocument(documentFixture.id, viewer);

    expect(document?.owners).toStrictEqual([{
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      pending: false,
      isSelf: false,
    }]);
    expect(getFolderPeopleMock).not.toHaveBeenCalled();
  });

  it('names every member of the document\'s folder as an owner', async () => {
    const folderId = 'f0f0f0f0-0000-4000-8000-000000000000';
    const ada = {
      id: otherUserId,
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      deletedAt: null,
    };
    const grace = {
      id: viewer.id,
      name: null,
      email: viewer.email,
      deletedAt: null,
    };
    getDocumentForViewerMock.mockResolvedValue(viewerDocument({
      userId: otherUserId,
      folderId,
      isFolderMember: true,
    }));
    getFolderPeopleMock.mockResolvedValueOnce([
      { id: 'member-1', userId: otherUserId, email: null },
      { id: 'member-2', userId: viewer.id, email: null },
    ]);
    getUserMock
      .mockResolvedValueOnce(ada)
      .mockResolvedValueOnce(ada)
      .mockResolvedValueOnce(grace);

    const [, document] = await openDocument(documentFixture.id, viewer);

    expect(getFolderPeopleMock).toHaveBeenCalledWith(folderId);
    expect(document?.owners).toStrictEqual([
      {
        name: 'Ada Lovelace',
        email: 'ada@example.com',
        pending: false,
        isSelf: false,
      },
      { name: null, email: viewer.email, pending: false, isSelf: true },
    ]);
  });

  it('names whoever is invited to the folder as a pending owner', async () => {
    const folderId = 'f0f0f0f0-0000-4000-8000-000000000000';
    const grace = {
      id: viewer.id,
      name: null,
      email: viewer.email,
      deletedAt: null,
    };
    getDocumentForViewerMock.mockResolvedValue(viewerDocument({
      userId: viewer.id,
      folderId,
      isFolderMember: true,
    }));
    getFolderPeopleMock.mockResolvedValueOnce([
      { id: 'member-1', userId: viewer.id, email: null },
      { id: 'invite-1', userId: null, email: 'ben@example.com' },
    ]);
    getUserMock.mockResolvedValue(grace);

    const [, document] = await openDocument(documentFixture.id, viewer);

    expect(document?.owners).toStrictEqual([
      { name: null, email: viewer.email, pending: false, isSelf: true },
      { name: null, email: 'ben@example.com', pending: true, isSelf: false },
    ]);
  });

  it('names nobody to a visitor through the link', async () => {
    getDocumentForViewerMock.mockResolvedValue(viewerDocument({
      userId: otherUserId,
      linkShared: true,
      collaborator: linkCollaborator(),
    }));
    getUserMock.mockResolvedValueOnce({
      id: otherUserId,
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      deletedAt: null,
    });

    const [, document] = await openDocument(documentFixture.id, viewer);

    expect(document?.owners).toStrictEqual([]);
    expect(getUserMock).toHaveBeenCalledTimes(1);
  });

  it('opens a document of the viewer\'s folder as their own', async () => {
    getDocumentForViewerMock.mockResolvedValue(viewerDocument({
      userId: otherUserId,
      isFolderMember: true,
    }));

    const [error, document] = await openDocument(
      documentFixture.id,
      viewer,
    );

    expect(error).toBeNull();
    expect(document).toMatchObject({
      isOwner: true,
      readOnly: false,
      hasJoined: false,
    });
    expect(connectCollaboratorMock).not.toHaveBeenCalled();
  });

  it('does not reconnect a returning visitor', async () => {
    getDocumentForViewerMock.mockResolvedValue(viewerDocument({
      userId: otherUserId,
      linkShared: true,
      collaborator: linkCollaborator(),
    }));

    const [, document] = await openDocument(
      documentFixture.id,
      viewer,
    );

    expect(document?.hasJoined).toBe(false);
    expect(connectCollaboratorMock).not.toHaveBeenCalled();
  });

  it('does not connect an anonymous visitor', async () => {
    getDocumentForViewerMock.mockResolvedValue(
      viewerDocument({ userId: otherUserId, linkShared: true }),
    );

    const [error, document] = await openDocument(documentFixture.id);

    expect(error).toBeNull();
    expect(document?.hasJoined).toBe(false);
    expect(connectCollaboratorMock).not.toHaveBeenCalled();
  });

  it('accepts a pending invite on the first open of a private document', async () => {
    getDocumentForViewerMock.mockResolvedValue(viewerDocument({
      userId: otherUserId,
      collaborator: invite('edit'),
    }));

    const [error, document] = await openDocument(documentFixture.id, viewer);

    expect(error).toBeNull();
    expect(document).toMatchObject({
      isOwner: false,
      readOnly: false,
      hasJoined: true,
    });
    expect(acceptInviteMock).toHaveBeenCalledWith({
      collaboratorId,
      userId: viewer.id,
    });
    expect(connectCollaboratorMock).not.toHaveBeenCalled();
  });

  it('accepts an invite already tied to the account', async () => {
    getDocumentForViewerMock.mockResolvedValue(viewerDocument({
      userId: otherUserId,
      collaborator: invite('edit', { linked: true }),
    }));

    const [, document] = await openDocument(documentFixture.id, viewer);

    expect(document?.hasJoined).toBe(true);
    expect(acceptInviteMock).toHaveBeenCalledWith({
      collaboratorId,
      userId: viewer.id,
    });
  });

  it('opens an accepted invite without joining again', async () => {
    getDocumentForViewerMock.mockResolvedValue(viewerDocument({
      userId: otherUserId,
      collaborator: invite('edit', { accepted: true }),
    }));

    const [, document] = await openDocument(documentFixture.id, viewer);

    expect(document?.hasJoined).toBe(false);
    expect(acceptInviteMock).not.toHaveBeenCalled();
    expect(connectCollaboratorMock).not.toHaveBeenCalled();
  });

  it('gives an invited person the access the owner set, not the link\'s', async () => {
    getDocumentForViewerMock.mockResolvedValue(viewerDocument({
      userId: otherUserId,
      linkShared: true,
      linkAccess: 'edit',
      collaborator: invite('view', { accepted: true }),
    }));

    const [, document] = await openDocument(documentFixture.id, viewer);

    expect(document?.readOnly).toBe(true);
  });
});

describe('shareDocument', () => {
  it('shares a document for its owner', async () => {
    setDocumentLinkSharedMock.mockResolvedValue({
      id: documentFixture.id,
      linkShared: true,
      linkAccess: 'view',
    });

    const [error, result] = await shareDocument({
      documentId: documentFixture.id,
      userId: userFixture.id,
      linkShared: true,
    });

    expect(error).toBeNull();
    expect(result?.linkShared).toBe(true);
    expect(setDocumentLinkSharedMock).toHaveBeenCalledWith({
      documentId: documentFixture.id,
      ownerId: userFixture.id,
      linkShared: true,
    }, 'tx');
    expect(removeLinkCollaboratorsMock).not.toHaveBeenCalled();
    expect(closeDocumentConnectionsMock).not.toHaveBeenCalled();
  });

  it('drops the collaborators in the same transaction when a document is '
    + 'unshared', async () => {
    setDocumentLinkSharedMock.mockResolvedValue({
      id: documentFixture.id,
      linkShared: false,
      linkAccess: 'view',
    });

    const [error, result] = await shareDocument({
      documentId: documentFixture.id,
      userId: userFixture.id,
      linkShared: false,
    });

    expect(error).toBeNull();
    expect(result?.linkShared).toBe(false);
    expect(removeLinkCollaboratorsMock)
      .toHaveBeenCalledWith(documentFixture.id, 'tx');
  });

  it('disconnects the collaborators editing right now', async () => {
    setDocumentLinkSharedMock.mockResolvedValue({
      id: documentFixture.id,
      linkShared: false,
      linkAccess: 'view',
    });

    await shareDocument({
      documentId: documentFixture.id,
      userId: userFixture.id,
      linkShared: false,
    });

    expect(closeDocumentConnectionsMock).toHaveBeenCalledWith({
      documentId: documentFixture.id,
      keepUserId: userFixture.id,
    });
  });

  it('denies somebody who does not own the document', async () => {
    setDocumentLinkSharedMock.mockResolvedValue(undefined);

    const [error] = await shareDocument({
      documentId: documentFixture.id,
      userId: otherUserId,
      linkShared: true,
    });

    expect(error).toBe(ShareDocumentError.PermissionDenied);
    expect(removeLinkCollaboratorsMock).not.toHaveBeenCalled();
    expect(closeDocumentConnectionsMock).not.toHaveBeenCalled();
  });

  it('reports the access the link starts with', async () => {
    setDocumentLinkSharedMock.mockResolvedValue({
      id: documentFixture.id,
      linkShared: true,
      linkAccess: 'view',
    });

    const [, result] = await shareDocument({
      documentId: documentFixture.id,
      userId: userFixture.id,
      linkShared: true,
    });

    expect(result?.linkAccess).toBe('view');
  });
});

describe('changeLinkAccess', () => {
  it('changes the access for the owner', async () => {
    setDocumentLinkAccessMock.mockResolvedValue({
      id: documentFixture.id,
      linkAccess: 'edit',
    });

    const [error, result] = await changeLinkAccess({
      documentId: documentFixture.id,
      userId: userFixture.id,
      linkAccess: 'edit',
    });

    expect(error).toBeNull();
    expect(result?.linkAccess).toBe('edit');
    expect(setDocumentLinkAccessMock).toHaveBeenCalledWith({
      documentId: documentFixture.id,
      ownerId: userFixture.id,
      linkAccess: 'edit',
    });
  });

  it('sends everybody else back for the access they have now', async () => {
    setDocumentLinkAccessMock.mockResolvedValue({
      id: documentFixture.id,
      linkAccess: 'view',
    });

    await changeLinkAccess({
      documentId: documentFixture.id,
      userId: userFixture.id,
      linkAccess: 'view',
    });

    expect(closeDocumentConnectionsMock).toHaveBeenCalledWith({
      documentId: documentFixture.id,
      keepUserId: userFixture.id,
    });
  });

  it('denies somebody who does not own the document', async () => {
    setDocumentLinkAccessMock.mockResolvedValue(undefined);

    const [error] = await changeLinkAccess({
      documentId: documentFixture.id,
      userId: otherUserId,
      linkAccess: 'edit',
    });

    expect(error).toBe(ChangeLinkAccessError.PermissionDenied);
  });
});

describe('getLiveAccess', () => {
  it('rejects an unknown document', async () => {
    getDocumentForViewerMock.mockResolvedValue(undefined);

    expect(await getLiveAccess(documentFixture.id, viewer))
      .toBeUndefined();
  });

  it('lets the owner into a private document', async () => {
    getDocumentForViewerMock.mockResolvedValue(viewerDocument());

    expect(await getLiveAccess(documentFixture.id, viewer))
      .toStrictEqual({ readOnly: false });
  });

  it('lets a member of the document\'s folder edit like the owner', async () => {
    getDocumentForViewerMock.mockResolvedValue(viewerDocument({
      userId: otherUserId,
      isFolderMember: true,
    }));

    expect(await getLiveAccess(documentFixture.id, viewer))
      .toStrictEqual({ readOnly: false });
  });

  it('rejects everybody from the documents of a deleted account', async () => {
    getDocumentForViewerMock.mockResolvedValue(viewerDocument({
      userId: otherUserId,
      linkShared: true,
    }));
    getUserMock.mockResolvedValueOnce({
      id: otherUserId,
      deletedAt: new Date(),
    });

    expect(await getLiveAccess(documentFixture.id, viewer)).toBeUndefined();
  });

  it('lets the owner into a deleted document read-only', async () => {
    getDocumentForViewerMock.mockResolvedValue(
      viewerDocument({ deletedAt: new Date() }),
    );

    expect(await getLiveAccess(documentFixture.id, viewer))
      .toStrictEqual({ readOnly: true });
  });

  it('rejects anybody else from a deleted document', async () => {
    getDocumentForViewerMock.mockResolvedValue(viewerDocument({
      userId: otherUserId,
      linkShared: true,
      deletedAt: new Date(),
    }));

    expect(await getLiveAccess(documentFixture.id, viewer))
      .toBeUndefined();
  });

  it('rejects a visitor of a private document', async () => {
    getDocumentForViewerMock.mockResolvedValue(
      viewerDocument({ userId: otherUserId }),
    );

    expect(await getLiveAccess(documentFixture.id, viewer))
      .toBeUndefined();
  });

  it('lets an anonymous visitor read a shared document', async () => {
    getDocumentForViewerMock.mockResolvedValue(
      viewerDocument({ userId: otherUserId, linkShared: true }),
    );

    expect(await getLiveAccess(documentFixture.id))
      .toStrictEqual({ readOnly: true });
  });

  it('lets a visitor edit when the link allows it', async () => {
    getDocumentForViewerMock.mockResolvedValue(
      viewerDocument({
        userId: otherUserId,
        linkShared: true,
        linkAccess: 'edit',
      }),
    );

    expect(await getLiveAccess(documentFixture.id))
      .toStrictEqual({ readOnly: false });
  });

  it('leaves the owner editing whatever the link allows', async () => {
    getDocumentForViewerMock.mockResolvedValue(viewerDocument());

    expect(await getLiveAccess(documentFixture.id, viewer))
      .toStrictEqual({ readOnly: false });
  });

  it('does not connect a collaborator', async () => {
    getDocumentForViewerMock.mockResolvedValue(
      viewerDocument({ userId: otherUserId, linkShared: true }),
    );

    await getLiveAccess(documentFixture.id, viewer);

    expect(connectCollaboratorMock).not.toHaveBeenCalled();
  });

  it('lets an invited person into a private document with their access', async () => {
    getDocumentForViewerMock.mockResolvedValue(viewerDocument({
      userId: otherUserId,
      collaborator: invite('view', { accepted: true }),
    }));

    expect(await getLiveAccess(documentFixture.id, viewer))
      .toStrictEqual({ readOnly: true });
  });

  it('lets a pending invite in without accepting it', async () => {
    getDocumentForViewerMock.mockResolvedValue(viewerDocument({
      userId: otherUserId,
      collaborator: invite('edit'),
    }));

    expect(await getLiveAccess(documentFixture.id, viewer))
      .toStrictEqual({ readOnly: false });
    expect(acceptInviteMock).not.toHaveBeenCalled();
  });
});

describe('deleteDocument', () => {
  it('soft deletes a document for its owner', async () => {
    softDeleteDocumentMock.mockResolvedValue({
      id: documentFixture.id,
      deletedAt: new Date(),
    });

    const [error, result] = await deleteDocument(
      documentFixture.id,
      userFixture.id,
    );

    expect(error).toBeNull();
    expect(result).toStrictEqual({ id: documentFixture.id });
    expect(softDeleteDocumentMock)
      .toHaveBeenCalledWith(documentFixture.id, userFixture.id, 'tx');
  });

  it('drops the collaborators and closes every connection', async () => {
    softDeleteDocumentMock.mockResolvedValue({
      id: documentFixture.id,
      deletedAt: new Date(),
    });

    await deleteDocument(documentFixture.id, userFixture.id);

    expect(removeLinkCollaboratorsMock)
      .toHaveBeenCalledWith(documentFixture.id, 'tx');
    expect(closeDocumentConnectionsMock).toHaveBeenCalledWith({
      documentId: documentFixture.id,
    });
  });

  it('unpins it for everybody', async () => {
    softDeleteDocumentMock.mockResolvedValue({
      id: documentFixture.id,
      deletedAt: new Date(),
    });

    await deleteDocument(documentFixture.id, userFixture.id);

    expect(deleteDocumentPinsMock)
      .toHaveBeenCalledWith(documentFixture.id, 'tx');
  });

  it('denies somebody who does not own the document', async () => {
    softDeleteDocumentMock.mockResolvedValue(undefined);

    const [error] = await deleteDocument(documentFixture.id, otherUserId);

    expect(error).toBe(DeleteDocumentError.PermissionDenied);
    expect(removeLinkCollaboratorsMock).not.toHaveBeenCalled();
    expect(closeDocumentConnectionsMock).not.toHaveBeenCalled();
  });
});

describe('leaveDocument', () => {
  it('removes an invited person\'s rows and closes their connections', async () => {
    getDocumentForViewerMock.mockResolvedValue(viewerDocument({
      userId: otherUserId,
      collaborator: invite('edit', { accepted: true }),
    }));

    const [error, result] = await leaveDocument(documentFixture.id, viewer);

    expect(error).toBeNull();
    expect(result).toStrictEqual({ id: documentFixture.id });
    expect(removeViewerCollaboratorsMock).toHaveBeenCalledWith({
      documentId: documentFixture.id,
      viewer,
    }, 'tx');
    expect(deletePinMock).toHaveBeenCalledWith({
      documentId: documentFixture.id,
      userId: viewer.id,
    }, 'tx');
    expect(closeDocumentConnectionsMock).toHaveBeenCalledWith({
      documentId: documentFixture.id,
      userId: viewer.id,
    });
  });

  it('leaves the connections open while the link is on', async () => {
    getDocumentForViewerMock.mockResolvedValue({
      ...linkDocument('edit'),
      collaborator: linkCollaborator(),
    });

    const [error] = await leaveDocument(documentFixture.id, viewer);

    expect(error).toBeNull();
    expect(removeViewerCollaboratorsMock).toHaveBeenCalled();
    expect(closeDocumentConnectionsMock).not.toHaveBeenCalled();
  });

  it('denies the owner, who would have to delete it', async () => {
    getDocumentForViewerMock.mockResolvedValue(viewerDocument());

    const [error] = await leaveDocument(documentFixture.id, viewer);

    expect(error).toBe(LeaveDocumentError.PermissionDenied);
    expect(removeViewerCollaboratorsMock).not.toHaveBeenCalled();
    expect(closeDocumentConnectionsMock).not.toHaveBeenCalled();
  });

  it('denies a document that does not exist', async () => {
    getDocumentForViewerMock.mockResolvedValue(undefined);

    const [error] = await leaveDocument(documentFixture.id, viewer);

    expect(error).toBe(LeaveDocumentError.PermissionDenied);
  });
});

describe('pinDocument', () => {
  it('pins a document the user owns', async () => {
    getDocumentForViewerMock.mockResolvedValue(viewerDocument({
      userId: viewer.id,
    }));

    const [error] = await pinDocument(documentFixture.id, viewer);

    expect(error).toBeNull();
    expect(insertPinMock).toHaveBeenCalledWith({
      documentId: documentFixture.id,
      userId: viewer.id,
    });
  });

  it('pins a document shared with the user, for them alone', async () => {
    getDocumentForViewerMock.mockResolvedValue({
      ...linkDocument('view'),
      collaborator: linkCollaborator(),
    });

    const [error] = await pinDocument(documentFixture.id, viewer);

    expect(error).toBeNull();
    expect(insertPinMock).toHaveBeenCalledWith({
      documentId: documentFixture.id,
      userId: viewer.id,
    });
  });

  it('refuses a deleted document', async () => {
    getDocumentForViewerMock.mockResolvedValue(viewerDocument({
      userId: viewer.id,
      deletedAt: new Date(),
    }));

    const [error] = await pinDocument(documentFixture.id, viewer);

    expect(error).toBe(PinDocumentError.NotFound);
    expect(insertPinMock).not.toHaveBeenCalled();
  });

  it('refuses a document the user never opened', async () => {
    getDocumentForViewerMock.mockResolvedValue(linkDocument('edit'));

    const [error] = await pinDocument(documentFixture.id, viewer);

    expect(error).toBe(PinDocumentError.NotFound);
    expect(insertPinMock).not.toHaveBeenCalled();
  });

  it('refuses a document that does not exist', async () => {
    getDocumentForViewerMock.mockResolvedValue(undefined);

    const [error] = await pinDocument(documentFixture.id, viewer);

    expect(error).toBe(PinDocumentError.NotFound);
  });
});

describe('unpinDocument', () => {
  it('removes the user\'s pin', async () => {
    await unpinDocument(documentFixture.id, viewer.id);

    expect(deletePinMock).toHaveBeenCalledWith({
      documentId: documentFixture.id,
      userId: viewer.id,
    });
  });
});

describe('restoreDocument', () => {
  it('restores a deleted document for its owner', async () => {
    restoreDocumentRowMock.mockResolvedValue({
      id: documentFixture.id,
      deletedAt: null,
    });

    const [error, result] = await restoreDocument(
      documentFixture.id,
      userFixture.id,
    );

    expect(error).toBeNull();
    expect(result).toStrictEqual({ id: documentFixture.id });
    expect(restoreDocumentRowMock)
      .toHaveBeenCalledWith(documentFixture.id, userFixture.id);
  });

  it('closes the read-only connections so the editor reconnects', async () => {
    restoreDocumentRowMock.mockResolvedValue({
      id: documentFixture.id,
      deletedAt: null,
    });

    await restoreDocument(documentFixture.id, userFixture.id);

    expect(closeDocumentConnectionsMock).toHaveBeenCalledWith({
      documentId: documentFixture.id,
    });
  });

  it('denies somebody who does not own the document', async () => {
    restoreDocumentRowMock.mockResolvedValue(undefined);

    const [error] = await restoreDocument(documentFixture.id, otherUserId);

    expect(error).toBe(DeleteDocumentError.PermissionDenied);
    expect(closeDocumentConnectionsMock).not.toHaveBeenCalled();
  });
});

describe('createDocument', () => {
  beforeEach(() => {
    createDocumentRowMock.mockResolvedValue(documentFixture);
  });

  it('creates a document below the free limit', async () => {
    countOwnedDocumentsMock.mockResolvedValue(FREE_DOCUMENT_LIMIT - 1);

    const result = await createDocument({
      ...userFixture,
      hasSubscription: false,
    });

    expect(result).toEqual([null, { id: documentFixture.id }]);
    expect(createDocumentRowMock).toHaveBeenCalledWith({
      userId: userFixture.id,
      folderId: null,
    }, 'tx');
    expect(incrementDailyStatMock)
      .toHaveBeenCalledWith('documentsCreated', 1, 'tx');
    expect(getUserFolderMock).not.toHaveBeenCalled();
  });

  it('files the document in a folder of the user\'s own', async () => {
    const folder = { id: randomUUID(), name: 'Work' };
    getUserFolderMock.mockResolvedValueOnce(folder);

    await createDocument({ ...userFixture, hasSubscription: true }, folder.id);

    expect(getUserFolderMock).toHaveBeenCalledWith(userFixture.id, folder.id);
    expect(createDocumentRowMock).toHaveBeenCalledWith({
      userId: userFixture.id,
      folderId: folder.id,
    }, 'tx');
  });

  it('files the document in no folder from somebody else\'s', async () => {
    getUserFolderMock.mockResolvedValueOnce(undefined);

    const user = { ...userFixture, hasSubscription: true };
    await createDocument(user, randomUUID());

    expect(createDocumentRowMock).toHaveBeenCalledWith({
      userId: userFixture.id,
      folderId: null,
    }, 'tx');
  });

  it('files the document in no folder from a fixed one', async () => {
    await createDocument({ ...userFixture, hasSubscription: true }, 'all');

    expect(getUserFolderMock).not.toHaveBeenCalled();
    expect(createDocumentRowMock).toHaveBeenCalledWith({
      userId: userFixture.id,
      folderId: null,
    }, 'tx');
  });

  it('refuses a free account at the limit', async () => {
    countOwnedDocumentsMock.mockResolvedValue(FREE_DOCUMENT_LIMIT);

    const result = await createDocument({
      ...userFixture,
      hasSubscription: false,
    });

    expect(result).toEqual([CreateDocumentError.LimitReached]);
    expect(createDocumentRowMock).not.toHaveBeenCalled();
    expect(incrementDailyStatMock).not.toHaveBeenCalled();
  });

  it('does not limit a subscribed account', async () => {
    countOwnedDocumentsMock.mockResolvedValue(FREE_DOCUMENT_LIMIT + 10);

    const result = await createDocument({
      ...userFixture,
      hasSubscription: true,
    });

    expect(result).toEqual([null, { id: documentFixture.id }]);
  });

  it('lets a free account at its limit create one in a shared folder', async () => {
    const folder = { id: randomUUID(), name: 'Team', isShared: true };
    getUserFolderMock.mockResolvedValueOnce(folder);
    countOwnedDocumentsMock.mockResolvedValue(FREE_DOCUMENT_LIMIT);

    const result = await createDocument(
      { ...userFixture, hasSubscription: false },
      folder.id,
    );

    expect(result).toEqual([null, { id: documentFixture.id }]);
    expect(createDocumentRowMock).toHaveBeenCalledWith({
      userId: userFixture.id,
      folderId: folder.id,
    }, 'tx');
  });

  it('refuses a free account at the limit in a folder of its own', async () => {
    const folder = { id: randomUUID(), name: 'Mine', isShared: false };
    getUserFolderMock.mockResolvedValueOnce(folder);
    countOwnedDocumentsMock.mockResolvedValue(FREE_DOCUMENT_LIMIT);

    const result = await createDocument(
      { ...userFixture, hasSubscription: false },
      folder.id,
    );

    expect(result).toEqual([CreateDocumentError.LimitReached]);
    expect(createDocumentRowMock).not.toHaveBeenCalled();
  });
});

describe('getDocumentList', () => {
  it('leaves out the documents of a deleted account', async () => {
    getDocumentListMock.mockResolvedValue([
      { id: 'own', userId: userFixture.id },
      { id: 'shared', userId: otherUserId },
      { id: 'gone', userId: 'deleted-owner' },
    ]);
    getDeletedUserIdsMock.mockResolvedValueOnce(['deleted-owner']);

    const list = await getDocumentList(userFixture.id);

    expect(list.map(({ id }) => id)).toStrictEqual(['own', 'shared']);
    expect(getDeletedUserIdsMock)
      .toHaveBeenCalledWith([otherUserId, 'deleted-owner']);
  });
});

describe('getSharedDocumentList', () => {
  it('leaves out the documents of a deleted account', async () => {
    getSharedDocumentListMock.mockResolvedValue([
      { id: 'shared', userId: otherUserId },
      { id: 'gone', userId: 'deleted-owner' },
    ]);
    getDeletedUserIdsMock.mockResolvedValueOnce(['deleted-owner']);

    const list = await getSharedDocumentList(userFixture.id);

    expect(list.map(({ id }) => id)).toStrictEqual(['shared']);
  });
});

describe('getDocumentNavigation', () => {
  it('lists all documents and counts the folders from them', async () => {
    countDocumentsMock.mockResolvedValue({ total: 2, owned: 1, deleted: 3 });
    getDocumentListMock.mockResolvedValue([
      { id: 'own', userId: userFixture.id, isOwner: true },
      { id: 'co-owned', userId: otherUserId, isOwner: true },
      { id: 'shared', userId: otherUserId, isOwner: false },
    ]);
    getDeletedUserIdsMock.mockResolvedValueOnce([]);

    const navigation = await getDocumentNavigation(userFixture.id, 'all');

    expect(navigation.documents.map(({ id }) => id))
      .toStrictEqual(['own', 'co-owned', 'shared']);
    expect(navigation.counts).toStrictEqual({ all: 3, shared: 1, deleted: 3 });
    expect(navigation.ownedCount).toBe(1);
    expect(getSharedDocumentListMock).not.toHaveBeenCalled();
    expect(getDeletedDocumentListMock).not.toHaveBeenCalled();
  });

  it('lists the shared documents without loading all of them', async () => {
    countDocumentsMock.mockResolvedValue({ total: 6, owned: 4, deleted: 0 });
    getSharedDocumentListMock.mockResolvedValue([
      { id: 'shared', userId: otherUserId },
    ]);
    getDeletedUserIdsMock.mockResolvedValueOnce([]);

    const navigation = await getDocumentNavigation(userFixture.id, 'shared');

    expect(navigation.documents).toStrictEqual([
      { id: 'shared', userId: otherUserId, isOwner: false },
    ]);
    expect(navigation.counts).toStrictEqual({ all: 7, shared: 1, deleted: 0 });
    expect(getDocumentListMock).not.toHaveBeenCalled();
    expect(getDeletedDocumentListMock).not.toHaveBeenCalled();
  });

  it('lists the deleted documents', async () => {
    countDocumentsMock.mockResolvedValue({ total: 2, owned: 2, deleted: 1 });
    getSharedDocumentListMock.mockResolvedValue([]);
    getDeletedDocumentListMock.mockResolvedValue([{ id: 'deleted' }]);
    getDeletedUserIdsMock.mockResolvedValueOnce([]);

    const navigation = await getDocumentNavigation(userFixture.id, 'deleted');

    expect(navigation.documents)
      .toStrictEqual([{ id: 'deleted', isOwner: true }]);
    expect(navigation.counts).toStrictEqual({ all: 2, shared: 0, deleted: 1 });
    expect(getDocumentListMock).not.toHaveBeenCalled();
  });

  it('lists the documents filed in a folder of the user\'s own', async () => {
    countDocumentsMock.mockResolvedValue({ total: 2, owned: 2, deleted: 1 });
    getSharedDocumentListMock.mockResolvedValue([]);
    getDeletedUserIdsMock.mockResolvedValueOnce([]);
    const folder = { id: randomUUID(), name: 'Work' };
    const other = { id: randomUUID(), name: 'Home' };
    getUserFoldersMock.mockResolvedValueOnce([other, folder]);
    countFolderDocumentsMock.mockResolvedValueOnce(new Map([[folder.id, 1]]));
    getDocumentListMock.mockResolvedValue([
      { id: 'filed', userId: userFixture.id },
    ]);

    const navigation = await getDocumentNavigation(userFixture.id, folder.id);

    expect(getUserFoldersMock).toHaveBeenCalledWith(userFixture.id);
    expect(getDocumentListMock)
      .toHaveBeenCalledWith(userFixture.id, folder.id);
    expect(navigation.folder).toBe(folder.id);
    expect(navigation.folders).toStrictEqual([
      { ...other, count: 0 },
      { ...folder, count: 1 },
    ]);
    expect(navigation.documents.map(({ id }) => id)).toStrictEqual(['filed']);
    expect(navigation.counts).toStrictEqual({ all: 2, shared: 0, deleted: 1 });
    expect(getDeletedDocumentListMock).not.toHaveBeenCalled();
  });

  it('lists all documents for a folder that is not the user\'s', async () => {
    countDocumentsMock.mockResolvedValue({ total: 1, owned: 1, deleted: 0 });
    getDocumentListMock.mockResolvedValue([
      { id: 'own', userId: userFixture.id },
    ]);
    getDeletedUserIdsMock.mockResolvedValueOnce([]);
    getUserFoldersMock.mockResolvedValueOnce([]);

    const navigation = await getDocumentNavigation(
      userFixture.id,
      randomUUID(),
    );

    expect(navigation.folder).toBe('all');
    expect(navigation.documents.map(({ id }) => id)).toStrictEqual(['own']);
  });
});

describe('getRecentDocument', () => {
  it('opens the latest document of a folder of the user\'s own', async () => {
    const folder = randomUUID();
    getDocumentListMock.mockResolvedValueOnce([
      { id: 'filed', userId: userFixture.id },
    ]);

    const document = await getRecentDocument(userFixture.id, folder);

    expect(document?.id).toBe('filed');
    expect(getDocumentListMock).toHaveBeenCalledOnce();
    expect(getDocumentListMock).toHaveBeenCalledWith(userFixture.id, folder);
  });

  it('opens the latest shared document in the shared folder', async () => {
    getSharedDocumentListMock.mockResolvedValueOnce([
      { id: 'shared', userId: otherUserId },
    ]);
    getDeletedUserIdsMock.mockResolvedValueOnce([]);

    const document = await getRecentDocument(userFixture.id, 'shared');

    expect(document?.id).toBe('shared');
    expect(getDocumentListMock).not.toHaveBeenCalled();
  });

  it('falls back to all documents for an empty folder', async () => {
    getDocumentListMock
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 'latest', userId: userFixture.id }]);
    getDeletedUserIdsMock.mockResolvedValueOnce([]);

    const document = await getRecentDocument(userFixture.id, randomUUID());

    expect(document?.id).toBe('latest');
    expect(getDocumentListMock).toHaveBeenLastCalledWith(userFixture.id);
  });

  it('never opens a deleted document', async () => {
    getDocumentListMock.mockResolvedValueOnce([
      { id: 'latest', userId: userFixture.id },
    ]);
    getDeletedUserIdsMock.mockResolvedValueOnce([]);

    const document = await getRecentDocument(userFixture.id, 'deleted');

    expect(document?.id).toBe('latest');
    expect(getDeletedDocumentListMock).not.toHaveBeenCalled();
  });

  it('returns nothing for a user without documents', async () => {
    getDocumentListMock.mockResolvedValueOnce([]);
    getDeletedUserIdsMock.mockResolvedValueOnce([]);

    expect(await getRecentDocument(userFixture.id, 'all')).toBeUndefined();
  });
});

describe('getFolderSwitchDocumentId', () => {
  it('opens the latest document of a folder without the open one', async () => {
    const folder = randomUUID();
    getDocumentListMock.mockResolvedValueOnce([
      { id: 'latest', userId: userFixture.id },
      { id: 'older', userId: userFixture.id },
    ]);

    const documentId
      = await getFolderSwitchDocumentId(userFixture.id, folder, 'open');

    expect(documentId).toBe('latest');
    expect(getDocumentListMock).toHaveBeenCalledWith(userFixture.id, folder);
  });

  it('keeps the open document when the folder lists it', async () => {
    getDocumentListMock.mockResolvedValueOnce([
      { id: 'latest', userId: userFixture.id },
      { id: 'open', userId: userFixture.id },
    ]);

    const documentId
      = await getFolderSwitchDocumentId(userFixture.id, randomUUID(), 'open');

    expect(documentId).toBe('open');
  });

  it('keeps the open document when the folder is empty', async () => {
    getDocumentListMock.mockResolvedValueOnce([]);

    const documentId
      = await getFolderSwitchDocumentId(userFixture.id, randomUUID(), 'open');

    expect(documentId).toBe('open');
  });

  it('opens the latest shared document in the shared folder', async () => {
    getSharedDocumentListMock.mockResolvedValueOnce([
      { id: 'shared', userId: otherUserId },
    ]);
    getDeletedUserIdsMock.mockResolvedValueOnce([]);

    const documentId
      = await getFolderSwitchDocumentId(userFixture.id, 'shared', 'open');

    expect(documentId).toBe('shared');
  });

  it('opens the last deleted document in the deleted folder', async () => {
    getDeletedDocumentListMock.mockResolvedValueOnce([
      { id: 'deleted', userId: userFixture.id },
    ]);

    const documentId
      = await getFolderSwitchDocumentId(userFixture.id, 'deleted', 'open');

    expect(documentId).toBe('deleted');
  });

  it('keeps the open document in all documents', async () => {
    getDocumentListMock.mockResolvedValueOnce([
      { id: 'latest', userId: userFixture.id },
      { id: 'open', userId: userFixture.id },
    ]);
    getDeletedUserIdsMock.mockResolvedValueOnce([]);

    const documentId
      = await getFolderSwitchDocumentId(userFixture.id, 'all', 'open');

    expect(documentId).toBe('open');
  });

  it('leaves a deleted document for the latest of all documents', async () => {
    getDocumentListMock.mockResolvedValueOnce([
      { id: 'latest', userId: userFixture.id },
    ]);
    getDeletedUserIdsMock.mockResolvedValueOnce([]);

    const documentId
      = await getFolderSwitchDocumentId(userFixture.id, 'all', 'deleted');

    expect(documentId).toBe('latest');
    expect(getDocumentListMock).toHaveBeenCalledWith(userFixture.id);
  });
});

describe('createFolder', () => {
  it('creates a folder with the trimmed name', async () => {
    const folder = { id: randomUUID(), name: 'Work' };
    createFolderRowMock.mockResolvedValueOnce({ ...folder, extra: true });

    const result = await createFolder(userFixture, '  Work ');

    expect(createFolderRowMock).toHaveBeenCalledWith({
      userId: userFixture.id,
      name: 'Work',
    }, 'tx');
    expect(result).toStrictEqual([
      null,
      { ...folder, isShared: false, hasInvites: false, count: 0 },
    ]);
  });

  it('creates a folder below the free limit', async () => {
    countOwnFoldersMock.mockResolvedValueOnce(FREE_FOLDER_LIMIT - 1);
    createFolderRowMock.mockResolvedValueOnce({ id: randomUUID() });

    const [error] = await createFolder(
      { ...userFixture, hasSubscription: false },
      'Work',
    );

    expect(error).toBeNull();
    expect(countOwnFoldersMock).toHaveBeenCalledWith(userFixture.id);
  });

  it('refuses a free account at the limit', async () => {
    countOwnFoldersMock.mockResolvedValueOnce(FREE_FOLDER_LIMIT);

    const result = await createFolder(
      { ...userFixture, hasSubscription: false },
      'Work',
    );

    expect(result).toEqual([CreateFolderError.LimitReached]);
    expect(createFolderRowMock).not.toHaveBeenCalled();
    expect(incrementDailyStatMock).not.toHaveBeenCalled();
  });

  it('does not limit a subscribed account', async () => {
    createFolderRowMock.mockResolvedValueOnce({ id: randomUUID() });

    const [error] = await createFolder(
      { ...userFixture, hasSubscription: true },
      'Work',
    );

    expect(error).toBeNull();
    expect(countOwnFoldersMock).not.toHaveBeenCalled();
  });

  it('counts the folder in the daily stats', async () => {
    createFolderRowMock.mockResolvedValueOnce({ id: randomUUID() });

    await createFolder(userFixture, 'Work');

    expect(incrementDailyStatMock)
      .toHaveBeenCalledWith('foldersCreated', 1, 'tx');
  });
});

describe('renameFolder', () => {
  it('renames the user\'s folder to the trimmed name', async () => {
    const folder = { id: randomUUID(), name: 'Clients' };
    renameFolderRowMock.mockResolvedValueOnce({ ...folder, extra: true });

    const result = await renameFolder(userFixture, folder.id, ' Clients  ');

    expect(renameFolderRowMock).toHaveBeenCalledWith({
      id: folder.id,
      userId: userFixture.id,
      name: 'Clients',
    });
    expect(result).toStrictEqual(folder);
  });

  it('returns nothing for a folder that is not the user\'s', async () => {
    renameFolderRowMock.mockResolvedValueOnce(undefined);

    expect(await renameFolder(userFixture, randomUUID(), 'Clients'))
      .toBeUndefined();
  });
});

describe('moveDocument', () => {
  const folder = { id: randomUUID(), name: 'Clients', isShared: false };
  const sharedFolder = { id: randomUUID(), name: 'Team', isShared: true };
  const ownDocument = {
    id: documentFixture.id,
    userId: userFixture.id,
    folderId: null,
  };
  const memberDocument = {
    id: documentFixture.id,
    userId: randomUUID(),
    folderId: sharedFolder.id,
  };

  it('files the user\'s document in their folder', async () => {
    getUserFolderMock.mockResolvedValueOnce(folder);
    getOwnedDocumentMock.mockResolvedValueOnce(ownDocument);
    setDocumentFolderMock.mockResolvedValueOnce({
      id: documentFixture.id,
      folderId: folder.id,
    });

    const result
      = await moveDocument(documentFixture.id, userFixture, folder.id);

    expect(getUserFolderMock).toHaveBeenCalledWith(userFixture.id, folder.id);
    expect(setDocumentFolderMock).toHaveBeenCalledWith({
      documentId: documentFixture.id,
      userId: userFixture.id,
      folderId: folder.id,
    });
    expect(closeDocumentConnectionsMock).not.toHaveBeenCalled();
    expect(result).toStrictEqual([null]);
  });

  it('refuses a folder that is not the user\'s', async () => {
    getUserFolderMock.mockResolvedValueOnce(undefined);

    const result
      = await moveDocument(documentFixture.id, userFixture, folder.id);

    expect(setDocumentFolderMock).not.toHaveBeenCalled();
    expect(result).toStrictEqual([MoveDocumentError.NotFound]);
  });

  it('takes the user\'s document out of its folder', async () => {
    getOwnedDocumentMock
      .mockResolvedValueOnce({ ...ownDocument, folderId: folder.id });
    getUserFolderMock.mockResolvedValueOnce(folder);
    setDocumentFolderMock.mockResolvedValueOnce({
      id: documentFixture.id,
      folderId: null,
    });

    const result = await moveDocument(documentFixture.id, userFixture, null);

    expect(setDocumentFolderMock).toHaveBeenCalledWith({
      documentId: documentFixture.id,
      userId: userFixture.id,
      folderId: null,
    });
    expect(closeDocumentConnectionsMock).not.toHaveBeenCalled();
    expect(result).toStrictEqual([null]);
  });

  it('refuses a document the user does not own', async () => {
    getUserFolderMock.mockResolvedValueOnce(folder);
    getOwnedDocumentMock.mockResolvedValueOnce(undefined);

    const result
      = await moveDocument(documentFixture.id, userFixture, folder.id);

    expect(setDocumentFolderMock).not.toHaveBeenCalled();
    expect(result).toStrictEqual([MoveDocumentError.NotFound]);
  });

  it('leaves a document alone that is in the folder already', async () => {
    getUserFolderMock.mockResolvedValueOnce(sharedFolder);
    getOwnedDocumentMock.mockResolvedValueOnce(memberDocument);

    const result
      = await moveDocument(documentFixture.id, userFixture, sharedFolder.id);

    expect(setDocumentFolderMock).not.toHaveBeenCalled();
    expect(result).toStrictEqual([null]);
  });

  it('closes the others\' connections when it leaves a shared folder', async () => {
    getOwnedDocumentMock.mockResolvedValueOnce(memberDocument);
    getUserFolderMock.mockResolvedValueOnce(sharedFolder);
    setDocumentFolderMock.mockResolvedValueOnce({
      id: documentFixture.id,
      folderId: null,
    });

    const result = await moveDocument(documentFixture.id, userFixture, null);

    expect(getUserFolderMock)
      .toHaveBeenCalledWith(userFixture.id, sharedFolder.id);
    expect(closeDocumentConnectionsMock).toHaveBeenCalledWith({
      documentId: documentFixture.id,
      keepUserId: userFixture.id,
    });
    expect(result).toStrictEqual([null]);
  });
});

describe('deleteFolder', () => {
  const ownFolder = { id: randomUUID(), name: 'Work', isShared: false };

  it('deletes the user\'s folder', async () => {
    const id = randomUUID();
    getUserFolderMock.mockResolvedValueOnce(ownFolder);
    softDeleteFolderDocumentsMock.mockResolvedValueOnce([]);
    deleteFolderRowMock.mockResolvedValueOnce({ id });

    expect(await deleteFolder(userFixture, id))
      .toStrictEqual({ documentIds: [] });
    expect(deleteFolderRowMock)
      .toHaveBeenCalledWith({ id, userId: userFixture.id }, 'tx');
    expect(incrementDailyStatMock)
      .toHaveBeenCalledWith('foldersDeleted', 1, 'tx');
  });

  it('deletes its documents in the same transaction', async () => {
    const id = randomUUID();
    const documentIds = [randomUUID(), randomUUID()];
    getUserFolderMock.mockResolvedValueOnce(ownFolder);
    softDeleteFolderDocumentsMock.mockResolvedValueOnce(
      documentIds.map(documentId => ({ id: documentId })),
    );
    deleteFolderRowMock.mockResolvedValueOnce({ id });

    expect(await deleteFolder(userFixture, id))
      .toStrictEqual({ documentIds });
    expect(softDeleteFolderDocumentsMock)
      .toHaveBeenCalledWith(id, userFixture.id, 'tx');
    documentIds.forEach((documentId) => {
      expect(removeLinkCollaboratorsMock)
        .toHaveBeenCalledWith(documentId, 'tx');
      expect(deleteDocumentPinsMock).toHaveBeenCalledWith(documentId, 'tx');
      expect(closeDocumentConnectionsMock)
        .toHaveBeenCalledWith({ documentId });
    });
  });

  it('returns undefined for a folder that is not the user\'s', async () => {
    getUserFolderMock.mockResolvedValueOnce(undefined);

    expect(await deleteFolder(userFixture, randomUUID())).toBeUndefined();
    expect(softDeleteFolderDocumentsMock).not.toHaveBeenCalled();
    expect(incrementDailyStatMock).not.toHaveBeenCalled();
  });

  it('leaves a folder alone that others are in too', async () => {
    getUserFolderMock
      .mockResolvedValueOnce({ ...ownFolder, isShared: true });

    expect(await deleteFolder(userFixture, ownFolder.id)).toBeUndefined();
    expect(softDeleteFolderDocumentsMock).not.toHaveBeenCalled();
    expect(deleteFolderRowMock).not.toHaveBeenCalled();
  });
});

describe('removeFolderMember', () => {
  const folder = { id: randomUUID(), name: 'Team', isShared: true };
  const memberId = randomUUID();
  const longestMemberId = randomUUID();

  it('takes the member out and hands their documents on', async () => {
    const documentIds = [randomUUID(), randomUUID()];
    getUserFolderMock.mockResolvedValueOnce(folder);
    removeFolderMemberRowMock.mockResolvedValueOnce({ longestMemberId });
    getFolderDocumentIdsMock.mockResolvedValueOnce(documentIds);

    const removed
      = await removeFolderMember(userFixture, folder.id, memberId);

    expect(getUserFolderMock).toHaveBeenCalledWith(userFixture.id, folder.id);
    expect(removeFolderMemberRowMock)
      .toHaveBeenCalledWith({ folderId: folder.id, userId: memberId }, 'tx');
    expect(reassignFolderDocumentsMock).toHaveBeenCalledWith({
      folderId: folder.id,
      fromUserId: memberId,
      toUserId: longestMemberId,
    }, 'tx');
    expect(deleteFolderPinsMock)
      .toHaveBeenCalledWith({ folderId: folder.id, userId: memberId }, 'tx');
    expect(removed).toStrictEqual({ documentIds });
  });

  it('closes the member\'s connections to the folder\'s documents', async () => {
    const documentIds = [randomUUID(), randomUUID()];
    getUserFolderMock.mockResolvedValueOnce(folder);
    removeFolderMemberRowMock.mockResolvedValueOnce({ longestMemberId });
    getFolderDocumentIdsMock.mockResolvedValueOnce(documentIds);

    await removeFolderMember(userFixture, folder.id, memberId);

    documentIds.forEach((documentId) => {
      expect(closeDocumentConnectionsMock)
        .toHaveBeenCalledWith({ documentId, userId: memberId });
    });
  });

  it('lets the user leave the folder themselves', async () => {
    getUserFolderMock.mockResolvedValueOnce(folder);
    removeFolderMemberRowMock.mockResolvedValueOnce({ longestMemberId });
    getFolderDocumentIdsMock.mockResolvedValueOnce([]);

    const left
      = await removeFolderMember(userFixture, folder.id, userFixture.id);

    expect(removeFolderMemberRowMock).toHaveBeenCalledWith(
      { folderId: folder.id, userId: userFixture.id },
      'tx',
    );
    expect(left).toStrictEqual({ documentIds: [] });
  });

  it('refuses a user who is not in the folder', async () => {
    getUserFolderMock.mockResolvedValueOnce(undefined);

    expect(await removeFolderMember(userFixture, folder.id, memberId))
      .toBeUndefined();
    expect(removeFolderMemberRowMock).not.toHaveBeenCalled();
  });

  it('changes nothing when the member cannot be taken out', async () => {
    getUserFolderMock.mockResolvedValueOnce(folder);
    removeFolderMemberRowMock.mockResolvedValueOnce(undefined);

    expect(await removeFolderMember(userFixture, folder.id, memberId))
      .toBeUndefined();
    expect(reassignFolderDocumentsMock).not.toHaveBeenCalled();
    expect(deleteFolderPinsMock).not.toHaveBeenCalled();
    expect(closeDocumentConnectionsMock).not.toHaveBeenCalled();
  });
});

describe('getFolderDocumentId', () => {
  const folderId = randomUUID();

  it('opens the document worked on last in the folder', async () => {
    getDocumentListMock.mockResolvedValueOnce([
      { id: 'filed', userId: userFixture.id },
    ]);

    expect(await getFolderDocumentId(userFixture, folderId)).toBe('filed');
    expect(getDocumentListMock).toHaveBeenCalledWith(userFixture.id, folderId);
  });

  it('gives an account without a document its first one', async () => {
    getDocumentListMock.mockResolvedValue([]);
    getSharedDocumentListMock.mockResolvedValue([]);
    countOwnedDocumentsMock.mockResolvedValue(0);
    createDocumentRowMock.mockResolvedValue(documentFixture);

    expect(await getFolderDocumentId(userFixture, folderId))
      .toBe(documentFixture.id);
  });
});

describe('listFolderPeople', () => {
  const folder = { id: randomUUID(), name: 'Team', isShared: true };
  const ada = { id: randomUUID(), name: 'Ada', email: 'ada@example.com' };

  it('lists the members by their account and the invites by address', async () => {
    const [selfRowId, adaRowId, inviteId] = [
      randomUUID(),
      randomUUID(),
      randomUUID(),
    ];
    getUserFolderMock.mockResolvedValueOnce(folder);
    getFolderPeopleMock.mockResolvedValueOnce([
      { id: selfRowId, userId: userFixture.id, email: null },
      { id: adaRowId, userId: ada.id, email: 'old@example.com' },
      { id: inviteId, userId: null, email: 'grace@example.com' },
    ]);
    getUserMock
      .mockResolvedValueOnce(userFixture)
      .mockResolvedValueOnce(ada);

    expect(await listFolderPeople(userFixture, folder.id)).toStrictEqual([
      {
        id: selfRowId,
        name: userFixture.name,
        email: userFixture.email,
        pending: false,
        isSelf: true,
      },
      {
        id: adaRowId,
        name: 'Ada',
        email: 'ada@example.com',
        pending: false,
        isSelf: false,
      },
      {
        id: inviteId,
        name: null,
        email: 'grace@example.com',
        pending: true,
        isSelf: false,
      },
    ]);
  });

  it('lists nobody for a user who is not in the folder', async () => {
    getUserFolderMock.mockResolvedValueOnce(undefined);

    expect(await listFolderPeople(userFixture, folder.id)).toBeUndefined();
    expect(getFolderPeopleMock).not.toHaveBeenCalled();
  });
});

describe('inviteToFolder', () => {
  const folder = { id: randomUUID(), name: 'Team', isShared: false };
  const member = { ...userFixture, hasSubscription: true, name: 'Alex' };
  const inviteId = randomUUID();

  function inviteAddress(email: string, user = member) {
    return inviteToFolder({ folderId: folder.id, user, email });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    getUserFolderMock.mockResolvedValue(folder);
    getUserByEmailMock.mockResolvedValue(undefined);
    getFolderMemberIdsMock.mockResolvedValue([member.id]);
    countEmailLogsByUserMock.mockResolvedValue(0);
    insertFolderInviteMock.mockResolvedValue({ id: inviteId });
  });

  afterEach(() => {
    getUserFolderMock.mockReset();
    getFolderMemberIdsMock.mockReset().mockResolvedValue([]);
  });

  it('records the invite under the address as sign-in stores it', async () => {
    const [error, result] = await inviteAddress(' Grace@Example.com ');

    expect(error).toBeNull();
    expect(result).toStrictEqual({ email: 'grace@example.com' });
    expect(insertFolderInviteMock).toHaveBeenCalledWith({
      folderId: folder.id,
      email: 'grace@example.com',
    });
  });

  it('queues the e-mail scoped to the invite', async () => {
    await inviteAddress('grace@example.com');

    expect(queueEmailMock).toHaveBeenCalledWith({
      template: EmailTemplate.FolderInvite,
      input: {
        to: { email: 'grace@example.com' },
        inviteId,
        folderId: folder.id,
        folderName: 'Team',
        inviterName: 'Alex',
        inviterId: member.id,
      },
    });
  });

  it('refuses a user who is not in the folder', async () => {
    getUserFolderMock.mockResolvedValue(undefined);

    const [error] = await inviteAddress('grace@example.com');

    expect(error).toBe(InviteError.PermissionDenied);
    expect(insertFolderInviteMock).not.toHaveBeenCalled();
  });

  it('needs the paid plan', async () => {
    const [error] = await inviteAddress(
      'grace@example.com',
      { ...member, hasSubscription: false },
    );

    expect(error).toBe(InviteError.SubscriptionRequired);
    expect(insertFolderInviteMock).not.toHaveBeenCalled();
  });

  it('refuses the member\'s own address', async () => {
    const [error] = await inviteAddress(member.email.toUpperCase());

    expect(error).toBe(InviteError.Owner);
    expect(insertFolderInviteMock).not.toHaveBeenCalled();
  });

  it('refuses an invite past the limit shared with documents', async () => {
    countEmailLogsByUserMock.mockResolvedValue(DOCUMENT_INVITE_LIMIT);

    const [error] = await inviteAddress('grace@example.com');

    expect(error).toBe(InviteError.TooManyInvites);
    expect(insertFolderInviteMock).not.toHaveBeenCalled();
  });

  it('refuses the address of somebody who is in the folder', async () => {
    getUserByEmailMock.mockResolvedValue({ id: otherUserId });
    getFolderMemberIdsMock.mockResolvedValue([member.id, otherUserId]);

    const [error] = await inviteAddress('ada@example.com');

    expect(error).toBe(InviteError.AlreadyInvited);
    expect(insertFolderInviteMock).not.toHaveBeenCalled();
  });

  it('sends no second e-mail to an address invited already', async () => {
    insertFolderInviteMock.mockResolvedValue(undefined);

    const [error] = await inviteAddress('grace@example.com');

    expect(error).toBe(InviteError.AlreadyInvited);
    expect(queueEmailMock).not.toHaveBeenCalled();
  });
});

describe('acceptFolderInvite', () => {
  const folderId = randomUUID();
  const invited = { id: userFixture.id, email: 'Grace@Example.com' };

  beforeEach(() => {
    acceptFolderInviteRowMock.mockReset();
  });

  it('makes the invited address a member', async () => {
    getUserFolderMock.mockResolvedValueOnce(undefined);
    acceptFolderInviteRowMock.mockResolvedValueOnce({ id: randomUUID() });

    expect(await acceptFolderInvite(invited, folderId)).toBe(true);
    expect(acceptFolderInviteRowMock).toHaveBeenCalledWith({
      folderId,
      email: 'grace@example.com',
      userId: invited.id,
    });
  });

  it('leaves somebody who is in the folder already as they are', async () => {
    getUserFolderMock.mockResolvedValueOnce({ id: folderId });

    expect(await acceptFolderInvite(invited, folderId)).toBe(true);
    expect(acceptFolderInviteRowMock).not.toHaveBeenCalled();
  });

  it('lets nobody in without an invite', async () => {
    getUserFolderMock.mockResolvedValueOnce(undefined);
    acceptFolderInviteRowMock.mockResolvedValueOnce(undefined);

    expect(await acceptFolderInvite(invited, folderId)).toBe(false);
  });
});

describe('removeFolderPerson', () => {
  const folder = { id: randomUUID(), name: 'Team', isShared: true };
  const personId = randomUUID();
  const memberId = randomUUID();

  beforeEach(() => {
    deleteFolderInviteMock.mockReset();
    removeFolderMemberRowMock.mockReset();
    queueEmailMock.mockReset();
    getUserMock.mockReset();
  });

  function mockMemberRemoval(removedUserId: string) {
    getUserFolderMock
      .mockResolvedValueOnce(folder)
      .mockResolvedValueOnce(folder);
    getFolderPersonMock
      .mockResolvedValueOnce({ id: personId, userId: removedUserId });
    removeFolderMemberRowMock
      .mockResolvedValueOnce({ longestMemberId: userFixture.id });
    getFolderDocumentIdsMock.mockResolvedValueOnce([]);
  }

  it('tells a member by e-mail that somebody took them out', async () => {
    mockMemberRemoval(memberId);
    getUserMock.mockResolvedValueOnce({
      id: memberId,
      email: 'tom@example.com',
    });

    await removeFolderPerson(userFixture, folder.id, personId);

    expect(queueEmailMock).toHaveBeenCalledExactlyOnceWith({
      template: EmailTemplate.FolderRemoval,
      input: {
        to: { email: 'tom@example.com' },
        memberRowId: personId,
        folderName: folder.name,
        removerName: userFixture.name ?? userFixture.email,
        removerId: userFixture.id,
      },
    });
  });

  it('sends nothing to whoever takes themselves out', async () => {
    mockMemberRemoval(userFixture.id);
    getUserMock.mockResolvedValueOnce(userFixture);

    expect(await removeFolderPerson(userFixture, folder.id, personId))
      .toBe(true);
    expect(queueEmailMock).not.toHaveBeenCalled();
  });

  it('sends nothing when nobody was taken out', async () => {
    getUserFolderMock
      .mockResolvedValueOnce(folder)
      .mockResolvedValueOnce(folder);
    getFolderPersonMock
      .mockResolvedValueOnce({ id: personId, userId: memberId });
    removeFolderMemberRowMock.mockResolvedValueOnce(undefined);

    expect(await removeFolderPerson(userFixture, folder.id, personId))
      .toBe(false);
    expect(queueEmailMock).not.toHaveBeenCalled();
  });

  it('sends nothing for an invite that is taken back', async () => {
    getUserFolderMock.mockResolvedValueOnce(folder);
    getFolderPersonMock.mockResolvedValueOnce({ id: personId, userId: null });
    deleteFolderInviteMock.mockResolvedValueOnce({ id: personId });

    await removeFolderPerson(userFixture, folder.id, personId);

    expect(queueEmailMock).not.toHaveBeenCalled();
  });

  it('takes back an invite nobody accepted yet', async () => {
    getUserFolderMock.mockResolvedValueOnce(folder);
    getFolderPersonMock.mockResolvedValueOnce({ id: personId, userId: null });
    deleteFolderInviteMock.mockResolvedValueOnce({ id: personId });

    expect(await removeFolderPerson(userFixture, folder.id, personId))
      .toBe(true);
    expect(deleteFolderInviteMock)
      .toHaveBeenCalledWith({ folderId: folder.id, id: personId });
    expect(removeFolderMemberRowMock).not.toHaveBeenCalled();
  });

  it('takes a member out of the folder', async () => {
    getUserFolderMock
      .mockResolvedValueOnce(folder)
      .mockResolvedValueOnce(folder);
    getFolderPersonMock
      .mockResolvedValueOnce({ id: personId, userId: memberId });
    removeFolderMemberRowMock
      .mockResolvedValueOnce({ longestMemberId: userFixture.id });
    getFolderDocumentIdsMock.mockResolvedValueOnce([]);

    expect(await removeFolderPerson(userFixture, folder.id, personId))
      .toBe(true);
    expect(removeFolderMemberRowMock)
      .toHaveBeenCalledWith({ folderId: folder.id, userId: memberId }, 'tx');
    expect(deleteFolderInviteMock).not.toHaveBeenCalled();
  });

  it('refuses a user who is not in the folder', async () => {
    getUserFolderMock.mockResolvedValueOnce(undefined);
    getFolderPersonMock.mockResolvedValueOnce({ id: personId, userId: null });

    expect(await removeFolderPerson(userFixture, folder.id, personId))
      .toBe(false);
    expect(deleteFolderInviteMock).not.toHaveBeenCalled();
  });

  it('removes nobody who is not among the folder\'s people', async () => {
    getUserFolderMock.mockResolvedValueOnce(folder);
    getFolderPersonMock.mockResolvedValueOnce(undefined);

    expect(await removeFolderPerson(userFixture, folder.id, personId))
      .toBe(false);
  });
});

describe('leaveSharedFolders', () => {
  const shared = { id: randomUUID(), name: 'Team', isShared: true };
  const own = { id: randomUUID(), name: 'Mine', isShared: false };
  const longestMemberId = randomUUID();

  it('takes the user out of the folders others are in too', async () => {
    const documentIds = [randomUUID(), randomUUID()];
    getUserFoldersMock.mockResolvedValueOnce([own, shared]);
    removeFolderMemberRowMock.mockResolvedValueOnce({ longestMemberId });
    getFolderDocumentIdsMock.mockResolvedValueOnce(documentIds);

    const left = await leaveSharedFolders(userFixture.id, 'tx' as never);

    expect(getUserFoldersMock).toHaveBeenCalledWith(userFixture.id, 'tx');
    expect(removeFolderMemberRowMock).toHaveBeenCalledExactlyOnceWith(
      { folderId: shared.id, userId: userFixture.id },
      'tx',
    );
    expect(reassignFolderDocumentsMock).toHaveBeenCalledWith({
      folderId: shared.id,
      fromUserId: userFixture.id,
      toUserId: longestMemberId,
    }, 'tx');
    expect(deleteFolderPinsMock).toHaveBeenCalledWith(
      { folderId: shared.id, userId: userFixture.id },
      'tx',
    );
    expect(left).toStrictEqual(documentIds);
  });

  it('leaves a user without a shared folder where they are', async () => {
    getUserFoldersMock.mockResolvedValueOnce([own]);

    const left = await leaveSharedFolders(userFixture.id, 'tx' as never);

    expect(left).toStrictEqual([]);
    expect(removeFolderMemberRowMock).not.toHaveBeenCalled();
  });
});

describe('isInSharedFolder', () => {
  it('is true for a member of a folder others are in too', async () => {
    getUserFoldersMock.mockResolvedValueOnce([
      { id: randomUUID(), name: 'Mine', isShared: false },
      { id: randomUUID(), name: 'Team', isShared: true },
    ]);

    expect(await isInSharedFolder(userFixture.id)).toBe(true);
  });

  it('is false for a user whose folders are all their own', async () => {
    getUserFoldersMock.mockResolvedValueOnce([
      { id: randomUUID(), name: 'Mine', isShared: false },
    ]);

    expect(await isInSharedFolder(userFixture.id)).toBe(false);
  });
});

describe('getLatestDocumentId', () => {
  it('returns the document the user worked on last', async () => {
    getDocumentListMock.mockResolvedValue([{ id: 'latest' }, { id: 'older' }]);

    const id = await getLatestDocumentId(userFixture);

    expect(id).toBe('latest');
    expect(getDocumentListMock).toHaveBeenCalledWith(userFixture.id);
    expect(createDocumentRowMock).not.toHaveBeenCalled();
  });

  it('creates a document for a user without one', async () => {
    getDocumentListMock.mockResolvedValue([]);
    countOwnedDocumentsMock.mockResolvedValue(0);
    createDocumentRowMock.mockResolvedValue(documentFixture);

    const id = await getLatestDocumentId(userFixture);

    expect(id).toBe(documentFixture.id);
    expect(createDocumentRowMock).toHaveBeenCalledWith({
      userId: userFixture.id,
      folderId: null,
    }, 'tx');
  });
});

describe('purgeDeletedDocuments', () => {
  const before = new Date('2026-08-29T04:00:00Z');

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('deletes the rows, then the files, then counts them', async () => {
    const ids = [documentFixture.id];
    const calls: string[] = [];
    getDocumentIdsDeletedBeforeMock.mockResolvedValueOnce(ids);
    getDocumentAssetsMock.mockResolvedValue([
      { storageKey: 'documents/a/1.webp' },
      { storageKey: 'documents/a/2.webp' },
    ]);
    hardDeleteDocumentsMock.mockImplementation(() => {
      calls.push('rows');
      return 1;
    });
    deleteObjectsMock.mockImplementation(() => calls.push('files'));
    incrementDailyStatMock.mockImplementation(() => calls.push('stat'));

    const deletedCount = await purgeDeletedDocuments(before);

    expect(deletedCount).toBe(1);
    expect(getDocumentIdsDeletedBeforeMock)
      .toHaveBeenCalledWith(before, 100, 'tx');
    expect(getDocumentAssetsMock).toHaveBeenCalledWith(ids, 'tx');
    expect(hardDeleteDocumentsMock).toHaveBeenCalledWith(ids, 'tx');
    expect(deleteObjectsMock).toHaveBeenCalledWith([
      'documents/a/1.webp',
      'documents/a/2.webp',
    ]);
    expect(incrementDailyStatMock)
      .toHaveBeenCalledWith('documentsDeleted', 1, 'tx');
    expect(calls).toEqual(['rows', 'files', 'stat']);
  });

  it('fails the batch when the files cannot be deleted', async () => {
    getDocumentIdsDeletedBeforeMock.mockResolvedValueOnce(['a']);
    getDocumentAssetsMock.mockResolvedValue([{ storageKey: 'documents/a' }]);
    deleteObjectsMock.mockRejectedValueOnce(new Error('S3 is down'));

    await expect(purgeDeletedDocuments(before)).rejects.toThrow('S3 is down');
    expect(incrementDailyStatMock).not.toHaveBeenCalled();
  });

  it('keeps going while a batch comes back full', async () => {
    const fullBatch = Array.from({ length: 100 }, (_, i) => `id-${i}`);
    getDocumentIdsDeletedBeforeMock
      .mockResolvedValueOnce(fullBatch)
      .mockResolvedValueOnce(['last']);
    getDocumentAssetsMock.mockResolvedValue([]);

    const deletedCount = await purgeDeletedDocuments(before);

    expect(deletedCount).toBe(101);
    expect(hardDeleteDocumentsMock).toHaveBeenCalledTimes(2);
  });

  it('stops when no document is due', async () => {
    getDocumentIdsDeletedBeforeMock.mockResolvedValueOnce([]);
    getDocumentAssetsMock.mockResolvedValue([]);

    expect(await purgeDeletedDocuments(before)).toBe(0);
    expect(getDocumentIdsDeletedBeforeMock).toHaveBeenCalledTimes(1);
  });
});

describe('invites', () => {
  const owner = { ...userFixture, hasSubscription: true };
  const inviteId = 'b2c3d4e5-0000-4000-8000-000000000000';

  function ownedDocument(overrides?: Partial<{
    userId: string;
    isFolderMember: boolean;
    deletedAt: Date | null;
  }>) {
    return {
      id: documentFixture.id,
      title: documentFixture.title,
      linkShared: false,
      linkAccess: 'view',
      userId: owner.id,
      isFolderMember: false,
      deletedAt: null,
      ownerDeletedAt: null,
      collaborator: null,
      ...overrides,
    };
  }

  function inviteAddress(email: string) {
    return inviteCollaborator({
      documentId: documentFixture.id,
      user: owner,
      email,
      access: 'edit',
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    getDocumentForViewerMock.mockResolvedValue(ownedDocument());
    getUserByEmailMock.mockResolvedValue(undefined);
    countEmailLogsByUserMock.mockResolvedValue(0);
    insertInviteMock.mockResolvedValue({ id: inviteId });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('listInvitedCollaborators', () => {
    it('marks an invite pending and keeps its name back until it was accepted', async () => {
      getInvitedCollaboratorsMock.mockResolvedValue([
        {
          id: collaboratorId,
          userId: otherUserId,
          email: 'ada@example.com',
          access: 'edit',
          acceptedAt: new Date(),
          name: 'Ada',
        },
        {
          id: inviteId,
          userId: otherUserId,
          email: 'grace@example.com',
          access: 'view',
          acceptedAt: null,
          name: 'Grace',
        },
      ]);

      expect(await listInvitedCollaborators(documentFixture.id)).toStrictEqual([
        {
          id: collaboratorId,
          name: 'Ada',
          email: 'ada@example.com',
          access: 'edit',
          pending: false,
          isSelf: false,
        },
        {
          id: inviteId,
          name: null,
          email: 'grace@example.com',
          access: 'view',
          pending: true,
          isSelf: false,
        },
      ]);
    });

    it('marks the viewer\'s own invite', async () => {
      getInvitedCollaboratorsMock.mockResolvedValue([{
        id: collaboratorId,
        userId: viewer.id,
        email: viewer.email,
        access: 'edit',
        acceptedAt: new Date(),
        name: 'Grace',
      }]);

      const [collaborator] = await listInvitedCollaborators(
        documentFixture.id,
        viewer,
      );

      expect(collaborator?.isSelf).toBe(true);
    });
  });

  describe('inviteCollaborator', () => {
    it('records the invite and queues the e-mail keyed by it', async () => {
      const [error, result] = await inviteAddress(' Grace@Example.com ');

      expect(error).toBeNull();
      expect(result).toStrictEqual({ email: 'grace@example.com' });
      expect(insertInviteMock).toHaveBeenCalledWith({
        documentId: documentFixture.id,
        email: 'grace@example.com',
        access: 'edit',
        userId: undefined,
      });
      expect(queueEmailMock).toHaveBeenCalledWith({
        template: EmailTemplate.DocumentInvite,
        input: {
          to: { email: 'grace@example.com' },
          inviteId,
          documentId: documentFixture.id,
          documentTitle: documentFixture.title,
          inviterName: owner.name,
          inviterId: owner.id,
        },
      });
    });

    it('hands the account of the address over when there is one', async () => {
      getUserByEmailMock.mockResolvedValue({ id: otherUserId });

      await inviteAddress('grace@example.com');

      expect(getUserByEmailMock).toHaveBeenCalledWith('grace@example.com');
      expect(insertInviteMock).toHaveBeenCalledWith(
        expect.objectContaining({ userId: otherUserId }),
      );
    });

    it('names the owner by e-mail when they have no name', async () => {
      await inviteCollaborator({
        documentId: documentFixture.id,
        user: { ...owner, name: null },
        email: 'grace@example.com',
        access: 'view',
      });

      expect(queueEmailMock).toHaveBeenCalledWith({
        template: EmailTemplate.DocumentInvite,
        input: expect.objectContaining({ inviterName: owner.email }),
      });
    });

    it('refuses anybody but the owner', async () => {
      getDocumentForViewerMock.mockResolvedValue(
        ownedDocument({ userId: otherUserId }),
      );

      const [error] = await inviteAddress('grace@example.com');

      expect(error).toBe(InviteError.PermissionDenied);
      expect(insertInviteMock).not.toHaveBeenCalled();
    });

    it('invites for a member of the document\'s folder', async () => {
      getDocumentForViewerMock.mockResolvedValue(
        ownedDocument({ userId: otherUserId, isFolderMember: true }),
      );

      const [error] = await inviteAddress('grace@example.com');

      expect(error).toBeNull();
      expect(insertInviteMock).toHaveBeenCalled();
    });

    it('refuses a deleted document', async () => {
      getDocumentForViewerMock.mockResolvedValue(
        ownedDocument({ deletedAt: new Date() }),
      );

      const [error] = await inviteAddress('grace@example.com');

      expect(error).toBe(InviteError.PermissionDenied);
    });

    it('refuses an unknown document', async () => {
      getDocumentForViewerMock.mockResolvedValue(undefined);

      const [error] = await inviteAddress('grace@example.com');

      expect(error).toBe(InviteError.PermissionDenied);
    });

    it('needs the paid plan', async () => {
      const [error] = await inviteCollaborator({
        documentId: documentFixture.id,
        user: { ...owner, hasSubscription: false },
        email: 'grace@example.com',
        access: 'edit',
      });

      expect(error).toBe(InviteError.SubscriptionRequired);
      expect(insertInviteMock).not.toHaveBeenCalled();
    });

    it('refuses the owner\'s own address', async () => {
      const [error] = await inviteAddress(owner.email.toUpperCase());

      expect(error).toBe(InviteError.Owner);
      expect(insertInviteMock).not.toHaveBeenCalled();
    });

    it('refuses an address that is invited already', async () => {
      insertInviteMock.mockResolvedValue(undefined);

      const [error] = await inviteAddress('grace@example.com');

      expect(error).toBe(InviteError.AlreadyInvited);
      expect(queueEmailMock).not.toHaveBeenCalled();
    });

    it('counts the invite e-mails the owner sent in the last day', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-09-22T12:00:00Z'));
      countEmailLogsByUserMock.mockResolvedValue(DOCUMENT_INVITE_LIMIT - 1);

      const [error] = await inviteAddress('grace@example.com');

      expect(error).toBeNull();
      expect(countEmailLogsByUserMock).toHaveBeenCalledWith({
        userId: owner.id,
        templates: [
          EmailTemplate.DocumentInvite,
          EmailTemplate.FolderInvite,
        ],
        since: new Date('2026-09-21T12:00:00Z'),
      });
    });

    it('refuses an invite past the limit', async () => {
      countEmailLogsByUserMock.mockResolvedValue(DOCUMENT_INVITE_LIMIT);

      const [error] = await inviteAddress('grace@example.com');

      expect(error).toBe(InviteError.TooManyInvites);
      expect(insertInviteMock).not.toHaveBeenCalled();
      expect(queueEmailMock).not.toHaveBeenCalled();
    });
  });

  describe('changeCollaboratorAccess', () => {
    it('changes the access and reconnects the person', async () => {
      setCollaboratorAccessMock.mockResolvedValue({
        id: collaboratorId,
        userId: otherUserId,
        access: 'view',
      });

      const [error, result] = await changeCollaboratorAccess({
        documentId: documentFixture.id,
        userId: owner.id,
        collaboratorId,
        access: 'view',
      });

      expect(error).toBeNull();
      expect(result).toStrictEqual({ access: 'view' });
      expect(setCollaboratorAccessMock).toHaveBeenCalledWith({
        documentId: documentFixture.id,
        ownerId: owner.id,
        collaboratorId,
        access: 'view',
      });
      expect(closeDocumentConnectionsMock).toHaveBeenCalledWith({
        documentId: documentFixture.id,
        userId: otherUserId,
      });
    });

    it('reconnects everybody but the owner for a pending invite', async () => {
      setCollaboratorAccessMock.mockResolvedValue({
        id: collaboratorId,
        userId: null,
        access: 'view',
      });

      const [error] = await changeCollaboratorAccess({
        documentId: documentFixture.id,
        userId: owner.id,
        collaboratorId,
        access: 'view',
      });

      expect(error).toBeNull();
      expect(closeDocumentConnectionsMock).toHaveBeenCalledWith({
        documentId: documentFixture.id,
        keepUserId: owner.id,
      });
    });

    it('denies whoever the update refused', async () => {
      setCollaboratorAccessMock.mockResolvedValue(undefined);

      const [error] = await changeCollaboratorAccess({
        documentId: documentFixture.id,
        userId: otherUserId,
        collaboratorId,
        access: 'view',
      });

      expect(error).toBe(ChangeCollaboratorAccessError.PermissionDenied);
      expect(closeDocumentConnectionsMock).not.toHaveBeenCalled();
    });
  });

  describe('removeCollaborator', () => {
    it('deletes the row and closes the person\'s connections', async () => {
      deleteCollaboratorMock.mockResolvedValue({
        id: collaboratorId,
        userId: otherUserId,
      });

      const [error, result] = await removeCollaborator({
        documentId: documentFixture.id,
        userId: owner.id,
        collaboratorId,
      });

      expect(error).toBeNull();
      expect(result).toStrictEqual({ id: collaboratorId });
      expect(deleteCollaboratorMock).toHaveBeenCalledWith({
        documentId: documentFixture.id,
        ownerId: owner.id,
        collaboratorId,
      });
      expect(closeDocumentConnectionsMock).toHaveBeenCalledWith({
        documentId: documentFixture.id,
        userId: otherUserId,
      });
    });

    it('disconnects everybody but the owner for a pending invite', async () => {
      deleteCollaboratorMock.mockResolvedValue({
        id: collaboratorId,
        userId: null,
      });

      const [error] = await removeCollaborator({
        documentId: documentFixture.id,
        userId: owner.id,
        collaboratorId,
      });

      expect(error).toBeNull();
      expect(closeDocumentConnectionsMock).toHaveBeenCalledWith({
        documentId: documentFixture.id,
        keepUserId: owner.id,
      });
    });

    it('denies whoever the delete refused', async () => {
      deleteCollaboratorMock.mockResolvedValue(undefined);

      const [error] = await removeCollaborator({
        documentId: documentFixture.id,
        userId: otherUserId,
        collaboratorId,
      });

      expect(error).toBe(RemoveCollaboratorError.PermissionDenied);
    });
  });
});

describe('addImage', () => {
  it('stores the processed image and records it', async () => {
    getDocumentForViewerMock.mockResolvedValue(linkDocument('edit'));

    const [error, image] = await addImage({
      documentId,
      viewer,
      file: await createPng(2000, 1000),
    });

    expect(error).toBeNull();
    expect(image).toMatchObject({ width: 1600, height: 800 });
    expect(getDocumentForViewerMock).toHaveBeenCalledWith(documentId, viewer);

    const storageKey = `documents/${documentId}/${image!.id}.webp`;
    expect(putObjectMock).toHaveBeenCalledWith({
      key: storageKey,
      body: expect.any(Uint8Array),
      contentType: 'image/webp',
    });
    expect(createDocumentAssetMock).toHaveBeenCalledWith({
      id: image!.id,
      documentId,
      userId: viewer.id,
      storageKey,
      contentType: 'image/webp',
      byteSize: putObjectMock.mock.calls[0][0].body.byteLength,
      width: 1600,
      height: 800,
    });
  });

  it('stores an image of a signed out editor without an uploader', async () => {
    getDocumentForViewerMock.mockResolvedValue(linkDocument('edit'));

    await addImage({ documentId, file: await createPng(10, 10) });

    expect(createDocumentAssetMock).toHaveBeenCalledWith(
      expect.objectContaining({ userId: undefined }),
    );
  });

  it('refuses somebody without access', async () => {
    getDocumentForViewerMock.mockResolvedValue(undefined);

    const result = await addImage({
      documentId,
      viewer,
      file: await createPng(10, 10),
    });

    expect(result).toEqual([AddImageError.NotFound]);
    expect(putObjectMock).not.toHaveBeenCalled();
  });

  it('refuses somebody who may only read', async () => {
    getDocumentForViewerMock.mockResolvedValue(linkDocument('view'));

    const result = await addImage({
      documentId,
      viewer,
      file: await createPng(10, 10),
    });

    expect(result).toEqual([AddImageError.PermissionDenied]);
    expect(putObjectMock).not.toHaveBeenCalled();
  });

  it('refuses a file over 10 MB', async () => {
    getDocumentForViewerMock.mockResolvedValue(linkDocument('edit'));
    const file = new File(
      [new Uint8Array(10 * 1024 * 1024 + 1)],
      'huge.png',
      { type: 'image/png' },
    );

    const result = await addImage({ documentId, viewer, file });

    expect(result).toEqual([AddImageError.TooLarge]);
    expect(putObjectMock).not.toHaveBeenCalled();
  });

  it('refuses a file that is not an accepted image', async () => {
    getDocumentForViewerMock.mockResolvedValue(linkDocument('edit'));
    const file = new File(['<svg></svg>'], 'image.png', {
      type: 'image/png',
    });

    const result = await addImage({ documentId, viewer, file });

    expect(result).toEqual([AddImageError.UnsupportedType]);
    expect(putObjectMock).not.toHaveBeenCalled();
    expect(createDocumentAssetMock).not.toHaveBeenCalled();
  });
});

describe('copyImage', () => {
  const sourceDocumentId = 'c4a2d3e5-0000-4000-8000-000000000000';
  const source = {
    id: 'd5b3e4f6-0000-4000-8000-000000000000',
    documentId: sourceDocumentId,
    storageKey: `documents/${sourceDocumentId}/d5b3e4f6.webp`,
    contentType: 'image/webp',
    byteSize: 1234,
    width: 800,
    height: 600,
  };
  const src = `/doc/${sourceDocumentId}/assets/${source.id}`;

  it('copies the image into the document and records it', async () => {
    getDocumentForViewerMock.mockResolvedValue(linkDocument('edit'));
    getDocumentAssetMock.mockResolvedValue(source);

    const [error, image] = await copyImage({ documentId, viewer, src });

    expect(error).toBeNull();
    expect(image).toMatchObject({ width: 800, height: 600 });
    expect(getDocumentForViewerMock).toHaveBeenCalledWith(documentId, viewer);
    expect(getDocumentForViewerMock)
      .toHaveBeenCalledWith(sourceDocumentId, viewer);

    const storageKey = `documents/${documentId}/${image!.id}.webp`;
    expect(copyObjectMock).toHaveBeenCalledWith(source.storageKey, storageKey);
    expect(createDocumentAssetMock).toHaveBeenCalledWith({
      id: image!.id,
      documentId,
      userId: viewer.id,
      storageKey,
      contentType: 'image/webp',
      byteSize: 1234,
      width: 800,
      height: 600,
    });
  });

  it('does not copy into a document the viewer may only read', async () => {
    getDocumentForViewerMock.mockResolvedValue(linkDocument('view'));

    const result = await copyImage({ documentId, viewer, src });

    expect(result).toEqual([CopyImageError.PermissionDenied]);
    expect(copyObjectMock).not.toHaveBeenCalled();
  });

  it('does not copy from a document the viewer may not open', async () => {
    getDocumentForViewerMock
      .mockResolvedValueOnce(linkDocument('edit'))
      .mockResolvedValueOnce(undefined);
    getDocumentAssetMock.mockResolvedValue(source);

    const result = await copyImage({ documentId, viewer, src });

    expect(result).toEqual([CopyImageError.NotFound]);
    expect(copyObjectMock).not.toHaveBeenCalled();
  });

  it('does not copy an asset under another document', async () => {
    getDocumentForViewerMock.mockResolvedValue(linkDocument('edit'));
    getDocumentAssetMock.mockResolvedValue({ ...source, documentId });

    const result = await copyImage({ documentId, viewer, src });

    expect(result).toEqual([CopyImageError.NotFound]);
    expect(copyObjectMock).not.toHaveBeenCalled();
  });

  it('does not copy what is not one of our assets', async () => {
    getDocumentForViewerMock.mockResolvedValue(linkDocument('edit'));

    const result = await copyImage({
      documentId,
      viewer,
      src: 'https://example.com/image.png',
    });

    expect(result).toEqual([CopyImageError.NotFound]);
    expect(getDocumentAssetMock).not.toHaveBeenCalled();
  });

  it('does not exist for somebody who may not open the document', async () => {
    getDocumentForViewerMock.mockResolvedValue(undefined);

    expect(await copyImage({ documentId, src }))
      .toEqual([CopyImageError.NotFound]);
  });
});

describe('openAsset', () => {
  const asset = {
    id: 'b3f1c2d4-0000-4000-8000-000000000000',
    documentId,
    storageKey: `documents/${documentId}/b3f1c2d4.webp`,
    contentType: 'image/webp',
    byteSize: 1234,
  };
  const body = new ReadableStream();

  it('streams the asset to somebody who may open its document', async () => {
    getDocumentAssetMock.mockResolvedValue(asset);
    getDocumentForViewerMock.mockResolvedValue(linkDocument('view'));
    getObjectStreamMock.mockResolvedValue(body);

    const result = await openAsset(documentId, asset.id, viewer);

    expect(result).toEqual([null, {
      contentType: 'image/webp',
      byteSize: 1234,
      body,
    }]);
    expect(getDocumentForViewerMock).toHaveBeenCalledWith(documentId, viewer);
    expect(getObjectStreamMock).toHaveBeenCalledWith(asset.storageKey);
  });

  it('signs a CDN URL instead of streaming when there is a CDN', async () => {
    cdn.config = { url: 'https://cdn.example', tokenKey: 'key' };
    getDocumentAssetMock.mockResolvedValue(asset);
    getDocumentForViewerMock.mockResolvedValue(linkDocument('view'));

    const [error, opened] = await openAsset(documentId, asset.id, viewer);

    expect(error).toBeNull();
    expect(opened).toMatchObject({
      url: expect.stringMatching(
        `^https://cdn.example/${asset.storageKey}\\?token=HS256-`,
      ),
    });
    expect(getObjectStreamMock).not.toHaveBeenCalled();
  });

  it('does not exist for somebody who may not open the document', async () => {
    getDocumentAssetMock.mockResolvedValue(asset);
    getDocumentForViewerMock.mockResolvedValue(undefined);

    const result = await openAsset(documentId, asset.id, viewer);

    expect(result).toEqual([OpenAssetError.NotFound]);
    expect(getObjectStreamMock).not.toHaveBeenCalled();
  });

  it('does not exist under another document', async () => {
    getDocumentAssetMock.mockResolvedValue(asset);
    getDocumentForViewerMock.mockResolvedValue(linkDocument('edit'));

    const result = await openAsset(
      'c4a2d3e5-0000-4000-8000-000000000000',
      asset.id,
      viewer,
    );

    expect(result).toEqual([OpenAssetError.NotFound]);
    expect(getObjectStreamMock).not.toHaveBeenCalled();
  });

  it('does not exist when there is no such asset', async () => {
    getDocumentAssetMock.mockResolvedValue(undefined);

    expect(await openAsset(documentId, asset.id))
      .toEqual([OpenAssetError.NotFound]);
  });

  it('does not exist when the bucket has lost the file', async () => {
    getDocumentAssetMock.mockResolvedValue(asset);
    getDocumentForViewerMock.mockResolvedValue(linkDocument('edit'));
    getObjectStreamMock.mockResolvedValue(undefined);

    expect(await openAsset(documentId, asset.id))
      .toEqual([OpenAssetError.NotFound]);
  });
});

describe('signAssetUrl', () => {
  const cdnConfig = { url: 'https://cdn.example', tokenKey: 'key' };
  const key = 'documents/a/b.webp';

  it('hands out the same URL for the whole window', () => {
    const start = signAssetUrl(key, cdnConfig, 1_800_000_000_000);
    const end = signAssetUrl(key, cdnConfig, 1_800_000_299_000);

    expect(end.url).toBe(start.url);
    expect(start.url).toMatch(/&expires=1800000600$/);
  });

  it('may be kept until the window ends', () => {
    expect(signAssetUrl(key, cdnConfig, 1_800_000_000_000).maxAge).toBe(300);
    expect(signAssetUrl(key, cdnConfig, 1_800_000_299_000).maxAge).toBe(1);
  });

  it('hands out a new URL in the next window', () => {
    const next = signAssetUrl(key, cdnConfig, 1_800_000_300_000);

    expect(next.url).toMatch(/&expires=1800000900$/);
  });
});

describe('reportDocument', () => {
  const ownerEmail = 'owner@example.com';
  const reportId = 'c3d4e5f6-0000-4000-8000-000000000000';

  function report(overrides?: { details?: string }) {
    return reportDocument({
      documentId: documentFixture.id,
      user: viewer,
      reason: 'harassment',
      details: 'Insults a colleague by name.',
      ...overrides,
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    getDocumentForViewerMock.mockResolvedValue(viewerDocument({
      userId: otherUserId,
      linkShared: true,
    }));
    getUserMock.mockResolvedValue({ id: otherUserId, email: ownerEmail });
    countDocumentReportsByUserMock.mockResolvedValue(0);
    createDocumentReportMock.mockImplementation(async input => ({
      id: reportId,
      ...input,
    }));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('records the report and sends it keyed by its id', async () => {
    const [error] = await report();

    expect(error).toBeNull();
    expect(createDocumentReportMock).toHaveBeenCalledWith({
      documentId: documentFixture.id,
      userId: viewer.id,
      reason: 'harassment',
      details: 'Insults a colleague by name.',
    });
    expect(getUserMock).toHaveBeenCalledWith(otherUserId);
    expect(queueEmailMock).toHaveBeenCalledWith({
      template: EmailTemplate.DocumentReport,
      input: {
        reportId,
        reason: 'harassment',
        details: 'Insults a colleague by name.',
        documentId: documentFixture.id,
        documentTitle: documentFixture.title,
        ownerEmail,
        reporter: { id: viewer.id, email: viewer.email },
      },
    });
  });

  it('leaves out blank details', async () => {
    await report({ details: '   ' });

    expect(createDocumentReportMock).toHaveBeenCalledWith(
      expect.objectContaining({ details: null }),
    );
    expect(queueEmailMock).toHaveBeenCalledWith({
      template: EmailTemplate.DocumentReport,
      input: expect.objectContaining({ details: null }),
    });
  });

  it('lets somebody invited by e-mail report with the link off', async () => {
    getDocumentForViewerMock.mockResolvedValue(viewerDocument({
      userId: otherUserId,
      collaborator: {
        id: collaboratorId,
        source: 'invite',
        userId: viewer.id,
        email: viewer.email,
        access: 'view',
        acceptedAt: new Date(),
      },
    }));

    const [error] = await report();

    expect(error).toBeNull();
  });

  it('refuses the owner', async () => {
    getDocumentForViewerMock.mockResolvedValue(viewerDocument());

    const [error] = await report();

    expect(error).toBe(ReportDocumentError.PermissionDenied);
    expect(createDocumentReportMock).not.toHaveBeenCalled();
    expect(queueEmailMock).not.toHaveBeenCalled();
  });

  it('refuses somebody who cannot open the document', async () => {
    getDocumentForViewerMock.mockResolvedValue(viewerDocument({
      userId: otherUserId,
    }));

    const [error] = await report();

    expect(error).toBe(ReportDocumentError.PermissionDenied);
  });

  it('refuses a deleted document', async () => {
    getDocumentForViewerMock.mockResolvedValue(viewerDocument({
      userId: otherUserId,
      linkShared: true,
      deletedAt: new Date(),
    }));

    const [error] = await report();

    expect(error).toBe(ReportDocumentError.PermissionDenied);
  });

  it('refuses an unknown document', async () => {
    getDocumentForViewerMock.mockResolvedValue(undefined);

    const [error] = await report();

    expect(error).toBe(ReportDocumentError.PermissionDenied);
  });

  it('counts the reports the account sent in the last day', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-26T12:00:00Z'));
    countDocumentReportsByUserMock.mockResolvedValue(
      DOCUMENT_REPORT_LIMIT - 1,
    );

    const [error] = await report();

    expect(error).toBeNull();
    expect(countDocumentReportsByUserMock).toHaveBeenCalledWith({
      userId: viewer.id,
      since: new Date('2026-10-25T12:00:00Z'),
    });
  });

  it('refuses a report past the limit', async () => {
    countDocumentReportsByUserMock.mockResolvedValue(DOCUMENT_REPORT_LIMIT);

    const [error] = await report();

    expect(error).toBe(ReportDocumentError.TooManyReports);
    expect(createDocumentReportMock).not.toHaveBeenCalled();
    expect(queueEmailMock).not.toHaveBeenCalled();
  });
});
