import { randomUUID } from 'node:crypto';
import { href } from 'react-router';
import {
  IMAGE_CONTENT_TYPE,
  MAX_ASSET_UPLOAD_BYTES,
  SIGNED_ASSET_URL_WINDOW_SECONDS,
} from '~/constants/asset';
import {
  DOCUMENT_INVITE_LIMIT,
  DOCUMENT_INVITE_WINDOW_MS,
  DOCUMENT_REPORT_LIMIT,
  DOCUMENT_REPORT_WINDOW_MS,
  type DocumentAccess,
  type DocumentFolder,
  type DocumentLinkAccess,
  type DocumentReportReason,
} from '~/constants/document';
import { EmailTemplate } from '~/constants/email';
import {
  FREE_DOCUMENT_LIMIT,
  FREE_FOLDER_LIMIT,
} from '~/constants/subscription';
import { getConfig, type Config } from '~/config';
import { transaction, type Transaction } from '~/db';
import {
  copyObject,
  deleteObjects,
  getObjectStream,
  putObject,
} from '~/clients/storage';
import { closeDocumentConnections } from '~/live/connections';
import {
  acceptInvite,
  connectCollaborator,
  countDocuments,
  countFolderDocuments,
  countOwnedDocuments,
  createDocument as createDocumentRow,
  createDocumentAsset,
  deleteDocumentPins,
  deleteFolderPins,
  deleteUserCollaborators,
  deleteUserPins,
  detachUserAssets,
  getCollaboratingDocumentIds,
  getDocument,
  getDocumentAsset,
  getDocumentAssets,
  getFolderDocumentIds,
  getDocumentForViewer as getDocumentRowForViewer,
  getDeletedDocumentList,
  getDocumentIdsDeletedBefore,
  getDocumentList as getDocumentRows,
  getInvitedCollaborators,
  getOwnedDocument,
  getOwnedDocumentIds,
  getSharedDocumentList as getSharedDocumentRows,
  hardDeleteDocuments,
  inviteCollaborator as insertInvite,
  pinDocument as insertPin,
  reassignFolderDocuments,
  removeCollaborator as deleteCollaborator,
  removeLinkCollaborators,
  removeViewerCollaborators,
  restoreDocument as restoreDocumentRow,
  setCollaboratorAccess,
  setDocumentFolder,
  setDocumentLinkAccess,
  setDocumentLinkShared,
  softDeleteDocument,
  softDeleteFolderDocuments,
  unpinDocument as deletePin,
  type DocumentForViewer,
  type DocumentViewer,
} from '~/repos/document';
import { incrementDailyStat } from '~/repos/daily-stat';
import {
  countDocumentReportsByUser,
  createDocumentReport,
} from '~/repos/document-report';
import { countEmailLogsByUser } from '~/repos/email-log';
import {
  acceptFolderInvite as acceptFolderInviteRow,
  countOwnFolders,
  createFolder as createFolderRow,
  deleteFolder as deleteFolderRow,
  deleteFolderInvite,
  getFolderMemberIds,
  getFolderPeople,
  getFolderPerson,
  getUserFolder,
  getUserFolders,
  insertFolderInvite,
  removeFolderMember as removeFolderMemberRow,
  renameFolder as renameFolderRow,
} from '~/repos/folder';
import {
  getDeletedUserIds,
  getUser,
  getUserByEmail,
  type User,
} from '~/repos/user';
import { parseAssetSrc } from '~/utils/asset-src';
import { signBunnyUrl } from '~/utils/bunny-token';
import { isDocumentFolder } from '~/utils/document-folder';
import { renderDocumentPreview } from '~/utils/document-preview';
import { createInitialDocumentContent } from '~/utils/headless';
import { normalizeEmail } from '~/utils/email';
import { processImage } from '~/utils/image';
import { queueEmail } from './email-templates';

export type { DocumentViewer } from '~/repos/document';

export enum OpenDocumentError {
  NotFound,
  PermissionDenied,
}

export interface DocumentOwner {
  name: string | null;
  email: string;
  /** Invited to the document's folder and not in it yet. */
  pending: boolean;
  /** The one looking at the share panel. */
  isSelf: boolean;
}

export interface OpenDocument {
  title: string | null;
  /** True when the document is published to anyone with the link. */
  linkShared: boolean;
  /** What anyone with the link may do while the link is on. */
  linkAccess: DocumentLinkAccess;
  isOwner: boolean;
  /**
   * Whom the document belongs to, for the share panel. Empty for a viewer
   * who came in through the link, who learns no names.
   */
  owners: DocumentOwner[];
  /** A deleted document opens read-only, and only for its owner. */
  deleted: boolean;
  /** True when the viewer may read the document but not change it. */
  readOnly: boolean;
  /** True when this open connected the viewer as a new collaborator. */
  hasJoined: boolean;
  /**
   * The content as HTML, shown until the live connection has synced; null
   * when it cannot be drawn.
   */
  preview: string | null;
  /**
   * The signed CDN URL of each image the preview shows by its `src`, so
   * the editor loads what the preview already did; empty without a CDN.
   */
  assetUrls: Record<string, string>;
}

export type OpenDocumentResult
  = [OpenDocumentError] | [null, OpenDocument];

/**
 * Authorises a viewer for a document and connects them as a collaborator the
 * first time they open a shared one, so it appears in their navigation. An
 * invite is accepted the same way: opening the document while signed in
 * with the invited address ties the invite to the account.
 */
export async function openDocument(
  documentId: string,
  viewer?: DocumentViewer,
): Promise<OpenDocumentResult> {
  const document = await getDocumentForViewer(documentId, viewer);

  if (!document || isGone(document, viewer)) {
    return [OpenDocumentError.NotFound];
  }

  if (!hasAccess(document, viewer)) {
    return [OpenDocumentError.PermissionDenied];
  }

  const isOwner = isOwnedBy(document, viewer);
  let hasJoined = false;

  if (viewer && !isOwner && !document.collaborator) {
    await connectCollaborator({ documentId: document.id, userId: viewer.id });
    hasJoined = true;
  }

  if (viewer && isPendingInvite(document.collaborator)) {
    await acceptInvite({
      collaboratorId: document.collaborator.id,
      userId: viewer.id,
    });
    hasJoined = true;
  }

  let owners: DocumentOwner[] = [];

  if (isOwner || isInvited(document)) {
    owners = await getDocumentOwners(document, viewer);
  }

  // The doc route redirects whoever just joined and opens the document
  // again, so nothing is drawn for the first of the two.
  let assetUrls: Record<string, string> = {};
  let preview: string | null = null;

  if (!hasJoined) {
    const signedUrls = await getSignedAssetUrls(document.id);
    const drawn = await getDocumentPreview(document.id, signedUrls);

    preview = drawn.html;
    assetUrls = drawn.assetUrls;
  }

  return [null, {
    title: document.title,
    linkShared: document.linkShared,
    linkAccess: document.linkAccess,
    isOwner,
    owners,
    deleted: document.deletedAt !== null,
    readOnly: isReadOnlyFor(document, viewer),
    hasJoined,
    preview,
    assetUrls,
  }];
}

/**
 * Whom a document belongs to, by name: the members of its folder, whoever
 * has been in it longest first, then the addresses invited to the folder,
 * or the account behind it.
 */
async function getDocumentOwners(
  document: Pick<DocumentForViewer, 'userId' | 'folderId'>,
  viewer?: DocumentViewer,
): Promise<DocumentOwner[]> {
  if (!document.folderId) {
    const account = await getUser(document.userId);

    return account ? [toDocumentOwner(account, viewer)] : [];
  }

  const people = await getFolderPeople(document.folderId);
  const owners = await Promise.all(people.map(async (person) => {
    if (person.userId === null) {
      return {
        name: null,
        email: person.email ?? '',
        pending: true,
        isSelf: false,
      };
    }

    const account = await getUser(person.userId);

    return account ? toDocumentOwner(account, viewer) : undefined;
  }));

  return owners.filter(owner => owner !== undefined);
}

function toDocumentOwner(
  account: Pick<User, 'id' | 'name' | 'email'>,
  viewer?: DocumentViewer,
): DocumentOwner {
  return {
    name: account.name,
    email: account.email,
    pending: false,
    isSelf: account.id === viewer?.id,
  };
}

/**
 * Drawn from what was last stored, which the live document may be a few
 * seconds ahead of; the editor catches up when it syncs. A document nobody
 * has written in yet shows the empty heading the live server seeds it with,
 * so its placeholder is there from the first paint. A preview is only a
 * head start, so one that cannot be drawn is left out. Its images point
 * straight at the CDN, which saves the redirect on the first paint.
 */
async function getDocumentPreview(
  documentId: string,
  signedUrls: Record<string, string>,
) {
  const document = await getDocument(documentId);
  const assetUrls: Record<string, string> = {};

  if (!document) {
    return { html: null, assetUrls };
  }

  const content = document.content ?? createInitialDocumentContent();

  // An image taken out of the document keeps its file until the purge, so
  // only the images the content still shows get their URL handed out.
  const resolveImageSrc = (src: string) => {
    const signedUrl = signedUrls[src];

    if (!signedUrl) {
      return src;
    }

    assetUrls[src] = signedUrl;

    return signedUrl;
  };

  try {
    return { html: renderDocumentPreview(content, resolveImageSrc), assetUrls };
  }
  catch (error) {
    console.error('Could not draw the document preview', error);

    return { html: null, assetUrls: {} };
  }
}

/** The document's own assets by their `src`, signed for the CDN. */
async function getSignedAssetUrls(
  documentId: string,
): Promise<Record<string, string>> {
  const { cdn } = getConfig().storage;

  if (!cdn) {
    return {};
  }

  const assets = await getDocumentAssets([documentId]);

  return Object.fromEntries(assets.map(asset => [
    href('/doc/:id/assets/:assetId', { id: documentId, assetId: asset.id }),
    signAssetUrl(asset.storageKey, cdn).url,
  ]));
}

export interface LiveAccess {
  readOnly: boolean;
}

/**
 * The access a live connection gets: none, read-only for the owner of a
 * deleted document, for a link that only allows viewing and for an invite
 * that does, or full.
 */
export async function getLiveAccess(
  documentId: string,
  viewer?: DocumentViewer,
): Promise<LiveAccess | undefined> {
  const document = await getDocumentForViewer(documentId, viewer);

  if (!document || isGone(document, viewer) || !hasAccess(document, viewer)) {
    return undefined;
  }

  return { readOnly: isReadOnlyFor(document, viewer) };
}

export enum ShareDocumentError {
  PermissionDenied,
}

export type ShareDocumentResult
  = [ShareDocumentError]
    | [null, { linkShared: boolean; linkAccess: DocumentLinkAccess }];

export interface ShareDocumentInput {
  documentId: string;
  userId: string;
  linkShared: boolean;
}

/**
 * Turns the public link on or off. The update is scoped to whom the
 * document belongs, which in a folder is every member, so anybody else is
 * rejected without a separate lookup. It also puts the link access back
 * to viewing, so a link turned on always starts read-only. Turning it off
 * takes back what the link handed out and nothing else: the people
 * invited by e-mail keep their access, and reconnect after the close like
 * everybody else.
 */
export async function shareDocument(
  input: ShareDocumentInput,
): Promise<ShareDocumentResult> {
  const { documentId, userId, linkShared } = input;
  const document = await transaction(async (tx) => {
    const row = await setDocumentLinkShared({
      documentId,
      ownerId: userId,
      linkShared,
    }, tx);

    if (row && !linkShared) {
      await removeLinkCollaborators(row.id, tx);
    }

    return row;
  });

  if (!document) {
    return [ShareDocumentError.PermissionDenied];
  }

  if (!linkShared) {
    closeDocumentConnections({
      documentId: document.id,
      keepUserId: userId,
    });
  }

  return [null, {
    linkShared: document.linkShared,
    linkAccess: document.linkAccess,
  }];
}

export enum ChangeLinkAccessError {
  PermissionDenied,
}

export type ChangeLinkAccessResult
  = [ChangeLinkAccessError] | [null, { linkAccess: DocumentLinkAccess }];

export interface ChangeLinkAccessInput {
  documentId: string;
  userId: string;
  linkAccess: DocumentLinkAccess;
}

/**
 * Changes what anyone with the link may do. Owner scoped like
 * `shareDocument`, and refused for a document whose link is off: there is
 * no link to give access to. Everybody else's live connections are closed so
 * they reconnect with the access they have now instead of keeping the one
 * they opened the document with.
 */
export async function changeLinkAccess(
  input: ChangeLinkAccessInput,
): Promise<ChangeLinkAccessResult> {
  const { documentId, userId, linkAccess } = input;
  const document = await setDocumentLinkAccess({
    documentId,
    ownerId: userId,
    linkAccess,
  });

  if (!document) {
    return [ChangeLinkAccessError.PermissionDenied];
  }

  closeDocumentConnections({
    documentId: document.id,
    keepUserId: userId,
  });

  return [null, { linkAccess: document.linkAccess }];
}

export interface InvitedCollaborator {
  id: string;
  name: string | null;
  email: string;
  access: DocumentAccess;
  /** True until the invited address has opened the document. */
  pending: boolean;
  /** The one looking at the share panel. */
  isSelf: boolean;
}

/** The people the owner invited by e-mail, for the share panel. */
export async function listInvitedCollaborators(
  documentId: string,
  viewer?: { id: string },
): Promise<InvitedCollaborator[]> {
  const collaborators = await getInvitedCollaborators(documentId);

  return collaborators.map((collaborator) => {
    const pending = collaborator.acceptedAt === null;

    return {
      id: collaborator.id,
      // Inviting an address must not tell the owner whose account it is.
      name: pending ? null : collaborator.name,
      email: collaborator.email,
      access: collaborator.access,
      pending,
      isSelf: collaborator.userId === viewer?.id,
    };
  });
}

/** Why an invite to a document or to a folder was not sent. */
export enum InviteError {
  PermissionDenied,
  SubscriptionRequired,
  Owner,
  TooManyInvites,
  /** In a folder also somebody who is a member of it by now. */
  AlreadyInvited,
}

export type InviteCollaboratorResult
  = [InviteError] | [null, { email: string }];

export interface InviteCollaboratorInput {
  documentId: string;
  user: User;
  email: string;
  access: DocumentAccess;
}

/**
 * Invites somebody to a document by e-mail, which only whom the document
 * belongs to may do, every member of its folder included, and only on
 * the paid plan. The invite is recorded first and the e-mail carries its
 * id as the idempotency scope, so a retried send never goes out twice
 * while an invite sent afresh after a removal does. The address is
 * stored the way sign-in stores it, which is what lets the invite find
 * its account later. The invites one account may send in a day are capped
 * like the codes, counted from the e-mail log rather than the
 * collaborators, because removing an invite deletes its row and would
 * otherwise reset the count.
 */
export async function inviteCollaborator(
  input: InviteCollaboratorInput,
): Promise<InviteCollaboratorResult> {
  const { documentId, user, access } = input;
  const email = normalizeEmail(input.email);
  const document = await getDocumentForViewer(documentId, user);

  if (!document || !isOwnedBy(document, user) || document.deletedAt) {
    return [InviteError.PermissionDenied];
  }

  const refusal = await checkInvite(user, email);

  if (refusal !== undefined) {
    return [refusal];
  }

  const invitee = await getUserByEmail(email);
  const invite = await insertInvite({
    documentId: document.id,
    email,
    access,
    userId: invitee?.id,
  });

  if (!invite) {
    return [InviteError.AlreadyInvited];
  }

  await queueEmail({
    template: EmailTemplate.DocumentInvite,
    input: {
      to: { email },
      inviteId: invite.id,
      documentId: document.id,
      documentTitle: document.title,
      inviterName: user.name ?? user.email,
      inviterId: user.id,
    },
  });

  return [null, { email }];
}

/**
 * What keeps a user from inviting an address, to a document and to a
 * folder alike: inviting is part of the paid plan, nobody invites
 * themselves, and the two kinds of invite share one daily limit.
 */
async function checkInvite(user: User, email: string) {
  if (!user.hasSubscription) {
    return InviteError.SubscriptionRequired;
  }

  if (email === normalizeEmail(user.email)) {
    return InviteError.Owner;
  }

  if (!await canInvite(user.id)) {
    return InviteError.TooManyInvites;
  }

  return undefined;
}

async function canInvite(userId: string) {
  const count = await countEmailLogsByUser({
    userId,
    templates: [EmailTemplate.DocumentInvite, EmailTemplate.FolderInvite],
    since: new Date(Date.now() - DOCUMENT_INVITE_WINDOW_MS),
  });

  return count < DOCUMENT_INVITE_LIMIT;
}

export enum ChangeCollaboratorAccessError {
  PermissionDenied,
}

export type ChangeCollaboratorAccessResult
  = [ChangeCollaboratorAccessError] | [null, { access: DocumentAccess }];

export interface ChangeCollaboratorAccessInput {
  documentId: string;
  userId: string;
  collaboratorId: string;
  access: DocumentAccess;
}

/**
 * Changes what an invited person may do. Owner scoped through the update
 * like the link access. Only that person's live connections are closed, so
 * they reconnect with the access they have now and nobody else notices.
 */
export async function changeCollaboratorAccess(
  input: ChangeCollaboratorAccessInput,
): Promise<ChangeCollaboratorAccessResult> {
  const { documentId, userId, collaboratorId, access } = input;
  const collaborator = await setCollaboratorAccess({
    documentId,
    ownerId: userId,
    collaboratorId,
    access,
  });

  if (!collaborator) {
    return [ChangeCollaboratorAccessError.PermissionDenied];
  }

  closeCollaboratorConnections(documentId, userId, collaborator.userId);

  return [null, { access: collaborator.access }];
}

/**
 * An invite nobody has opened yet is not linked to an account, so whoever
 * holds the address may be connected without the row saying who they are:
 * then everybody but the owner reconnects.
 */
function closeCollaboratorConnections(
  documentId: string,
  ownerId: string,
  collaboratorUserId: string | null,
) {
  if (collaboratorUserId) {
    closeDocumentConnections({ documentId, userId: collaboratorUserId });
  }
  else {
    closeDocumentConnections({ documentId, keepUserId: ownerId });
  }
}

export enum RemoveCollaboratorError {
  PermissionDenied,
}

export type RemoveCollaboratorResult
  = [RemoveCollaboratorError] | [null, { id: string }];

export interface RemoveCollaboratorInput {
  documentId: string;
  userId: string;
  collaboratorId: string;
}

/**
 * Takes an invited person's access away. The row is hard deleted and
 * their live connections are closed, so the document is gone for them at
 * once — unless the link is on, in which case they are back to what
 * anyone with the link gets.
 */
export async function removeCollaborator(
  input: RemoveCollaboratorInput,
): Promise<RemoveCollaboratorResult> {
  const { documentId, userId, collaboratorId } = input;
  const collaborator = await deleteCollaborator({
    documentId,
    ownerId: userId,
    collaboratorId,
  });

  if (!collaborator) {
    return [RemoveCollaboratorError.PermissionDenied];
  }

  closeCollaboratorConnections(documentId, userId, collaborator.userId);

  return [null, { id: collaborator.id }];
}

export enum DeleteDocumentError {
  PermissionDenied,
}

export type DeleteDocumentResult
  = [DeleteDocumentError] | [null, { id: string }];

/**
 * Soft deletes a document. Whoever it belongs to may delete it, which in
 * a folder is every member, and collaborators are rejected by the scoped
 * update. Deleting also turns the link off: the
 * connections made through the link are dropped and every live connection
 * is closed, so the document is gone for everybody at once. The invites
 * stay, and come back with the document when it is restored.
 */
export async function deleteDocument(
  documentId: string,
  userId: string,
): Promise<DeleteDocumentResult> {
  const document = await transaction(async (tx) => {
    const row = await softDeleteDocument(documentId, userId, tx);

    if (row) {
      await clearDeletedDocument(row.id, tx);
    }

    return row;
  });

  if (!document) {
    return [DeleteDocumentError.PermissionDenied];
  }

  closeDocumentConnections({ documentId: document.id });

  return [null, { id: document.id }];
}

/**
 * What goes with a document when it is deleted: the people who came in
 * through the link, and its pins. A deleted document is never pinned, and
 * it comes back unpinned.
 */
async function clearDeletedDocument(documentId: string, tx: Transaction) {
  await removeLinkCollaborators(documentId, tx);
  await deleteDocumentPins(documentId, tx);
}

/**
 * Undoes a soft deletion for whoever the document belongs to, which in a
 * folder is every member: it comes back into the folder for all of them.
 * The document comes back private; turning the link on again is a
 * separate, deliberate step. The read-only connections to it are closed
 * like on delete, so the editor reconnects with full access the same way
 * in both directions.
 */
export async function restoreDocument(
  documentId: string,
  userId: string,
): Promise<DeleteDocumentResult> {
  const document = await restoreDocumentRow(documentId, userId);

  if (!document) {
    return [DeleteDocumentError.PermissionDenied];
  }

  closeDocumentConnections({ documentId: document.id });

  return [null, { id: document.id }];
}

export enum LeaveDocumentError {
  PermissionDenied,
}

export type LeaveDocumentResult
  = [LeaveDocumentError] | [null, { id: string }];

/**
 * What deleting is for somebody the document was shared with: they stop
 * being one of its collaborators, so it leaves their navigation and the
 * owner's share panel, while the document stays as it is for everybody
 * else. The owner has no row to remove and is refused. With the link off
 * their access goes with the row, so their live connections are closed;
 * with it on they could open the document again anyway, and a close would
 * have their own editor reconnect them through the link right away.
 */
export async function leaveDocument(
  documentId: string,
  viewer: DocumentViewer,
): Promise<LeaveDocumentResult> {
  const document = await getDocumentForViewer(documentId, viewer);

  if (!document?.collaborator) {
    return [LeaveDocumentError.PermissionDenied];
  }

  await transaction(async (tx) => {
    await removeViewerCollaborators({ documentId: document.id, viewer }, tx);
    await deletePin({ documentId: document.id, userId: viewer.id }, tx);
  });

  if (!document.linkShared) {
    closeDocumentConnections({ documentId: document.id, userId: viewer.id });
  }

  return [null, { id: document.id }];
}

export enum PinDocumentError {
  NotFound,
}

export type PinDocumentResult = [PinDocumentError] | [null];

/**
 * Pins a document to the top of the user's navigation, for them alone.
 * Only a document the navigation lists can be pinned: one the user owns
 * or was given, and never a deleted one.
 */
export async function pinDocument(
  documentId: string,
  viewer: DocumentViewer,
): Promise<PinDocumentResult> {
  const document = await getDocumentForViewer(documentId, viewer);

  if (
    !document
    || document.deletedAt !== null
    || isGone(document, viewer)
    || (!isOwnedBy(document, viewer) && !document.collaborator)
  ) {
    return [PinDocumentError.NotFound];
  }

  await insertPin({ documentId: document.id, userId: viewer.id });

  return [null];
}

/** Takes the user's pin off the document, if there is one. */
export async function unpinDocument(documentId: string, userId: string) {
  await deletePin({ documentId, userId });
}

export enum ReportDocumentError {
  PermissionDenied,
  TooManyReports,
}

export type ReportDocumentResult = [ReportDocumentError] | [null];

export interface ReportDocumentInput {
  documentId: string;
  user: Pick<User, 'id' | 'email'>;
  reason: DocumentReportReason;
  details?: string;
}

/**
 * Reports a document to us, which the app stores ask of content people
 * share with each other. Anybody who can open the document may report
 * it, but not its owner, and no account more often than
 * `DOCUMENT_REPORT_LIMIT` times a day. The report is recorded, kept for
 * `DOCUMENT_REPORT_RETENTION_DAYS`, and e-mailed to our inbox keyed by
 * its id.
 */
export async function reportDocument(
  input: ReportDocumentInput,
): Promise<ReportDocumentResult> {
  const { documentId, user, reason } = input;
  const document = await getDocumentForViewer(documentId, user);

  if (
    !document
    || isGone(document, user)
    || !hasAccess(document, user)
    || isOwnedBy(document, user)
  ) {
    return [ReportDocumentError.PermissionDenied];
  }

  const count = await countDocumentReportsByUser({
    userId: user.id,
    since: new Date(Date.now() - DOCUMENT_REPORT_WINDOW_MS),
  });

  if (count >= DOCUMENT_REPORT_LIMIT) {
    return [ReportDocumentError.TooManyReports];
  }

  const details = input.details?.trim() || null;
  const report = await createDocumentReport({
    documentId: document.id,
    userId: user.id,
    reason,
    details,
  });

  if (!report) {
    return [ReportDocumentError.PermissionDenied];
  }

  const owner = await getUser(document.userId);

  await queueEmail({
    template: EmailTemplate.DocumentReport,
    input: {
      reportId: report.id,
      reason,
      details,
      documentId: document.id,
      documentTitle: document.title,
      ownerEmail: owner?.email ?? document.userId,
      reporter: { id: user.id, email: user.email },
    },
  });

  return [null];
}

type DocumentAccessInfo = Pick<
  DocumentForViewer,
  | 'userId'
  | 'isFolderMember'
  | 'linkShared'
  | 'linkAccess'
  | 'deletedAt'
  | 'collaborator'
> & { ownerDeletedAt: Date | null };

/**
 * The document as the viewer sees it, with when its owner's account was
 * deleted, which takes it away from everybody.
 */
async function getDocumentForViewer(
  documentId: string,
  viewer?: DocumentViewer,
) {
  const document = await getDocumentRowForViewer(documentId, viewer);

  if (!document) {
    return undefined;
  }

  const owner = await getUser(document.userId);

  return { ...document, ownerDeletedAt: owner?.deletedAt ?? null };
}

/** Leaves out the documents of others whose account is deleted. */
async function withoutDeletedOwners<T extends { userId: string }>(
  userId: string,
  documents: T[],
) {
  const ownerIds = [...new Set(documents
    .map(document => document.userId)
    .filter(ownerId => ownerId !== userId))];
  const deletedOwnerIds = new Set(await getDeletedUserIds(ownerIds));

  return documents.filter(document => !deletedOwnerIds.has(document.userId));
}

/**
 * The documents the user owns or collaborates on for the navigation,
 * without the deleted ones and the ones of a deleted account.
 */
export async function getDocumentList(userId: string) {
  return await withoutDeletedOwners(userId, await getDocumentRows(userId));
}

/**
 * The documents of others shared with the user, without the deleted ones
 * and the ones of a deleted account.
 */
export async function getSharedDocumentList(userId: string) {
  return await withoutDeletedOwners(
    userId,
    await getSharedDocumentRows(userId),
  );
}

/**
 * A document in the navigation. The deleted ones do not say who else can
 * open them: deleting turns the link off.
 */
export interface NavigationDocument {
  id: string;
  title: string | null;
  userId: string;
  /** Theirs: they created it, or it is in a folder they are a member of. */
  isOwner: boolean;
  /** The owner's folder it is filed in, only listed for all documents. */
  folderId?: string | null;
  linkShared?: boolean;
  inviteShared?: boolean;
  /** When the user pinned it, never set for a deleted document. */
  pinnedAt?: Date | null;
}

export interface NavigationFolder {
  id: string;
  name: string;
  /** Somebody else is a member too. */
  isShared: boolean;
  /** Somebody is invited who has not joined yet. */
  hasInvites: boolean;
  /** The documents filed in it, deleted ones left out. */
  count: number;
}

export interface DocumentNavigation {
  /**
   * The folder `documents` lists: the one asked for, or all documents
   * when the user has no folder by that id.
   */
  folder: string;
  documents: NavigationDocument[];
  ownedCount: number;
  counts: Record<DocumentFolder, number>;
  /** The folders the user is a member of. */
  folders: NavigationFolder[];
}

/**
 * The documents of one folder of the navigation and how many each folder
 * holds. Only the open folder's documents are loaded: all documents
 * holds the user's own and the shared ones, so its count is the sum of
 * the two and does not need its list. The user's own are the ones they
 * created and the ones others filed in a folder they are a member of.
 * `ownedCount` is what the free plan's meter counts, the ones they
 * created that are not in a shared folder. A folder lists the documents
 * filed in it.
 */
export async function getDocumentNavigation(
  userId: string,
  requestedFolder: string,
): Promise<DocumentNavigation> {
  const [userFolders, folderCounts] = await Promise.all([
    getUserFolders(userId),
    countFolderDocuments(userId),
  ]);
  const folders = userFolders.map(folder => ({
    ...folder,
    count: folderCounts.get(folder.id) ?? 0,
  }));
  const folder = isDocumentFolder(requestedFolder)
    || folders.some(({ id }) => id === requestedFolder)
    ? requestedFolder
    : 'all';

  if (folder === 'all') {
    const [counts, documents] = await Promise.all([
      countDocuments(userId),
      getDocumentList(userId),
    ]);
    const shared = documents.filter(document => !document.isOwner);

    return {
      folder,
      documents,
      ownedCount: counts.owned,
      counts: {
        all: documents.length,
        shared: shared.length,
        deleted: counts.deleted,
      },
      folders,
    };
  }

  const [counts, sharedRows, listed] = await Promise.all([
    countDocuments(userId),
    getSharedDocumentList(userId),
    listFolderDocuments(userId, folder),
  ]);
  const shared = sharedRows.map(document => ({ ...document, isOwner: false }));

  return {
    folder,
    documents: folder === 'shared' ? shared : listed,
    ownedCount: counts.owned,
    counts: {
      all: counts.total + shared.length,
      shared: shared.length,
      deleted: counts.deleted,
    },
    folders,
  };
}

/**
 * The document the start page opens: the one worked on last in the
 * folder the reader was in, so they stay in it, or in all documents when
 * that folder holds none. A deleted one is never opened from there.
 */
export async function getRecentDocument(userId: string, folder: string) {
  let folderDocuments: { id: string }[] = [];
  if (folder === 'shared') {
    folderDocuments = await getSharedDocumentList(userId);
  }
  else if (!isDocumentFolder(folder)) {
    folderDocuments = await getDocumentRows(userId, folder);
  }

  if (folderDocuments.length > 0) {
    return folderDocuments[0];
  }

  const allDocuments = await getDocumentList(userId);

  return allDocuments[0];
}

/**
 * The document a switch to another folder opens: the one open stays when
 * the folder lists it or lists nothing, otherwise the folder's first,
 * the one worked on last (deleted last, in the deleted folder). All
 * documents lists every one but the deleted ones, so only a deleted one
 * leaves for it.
 */
export async function getFolderSwitchDocumentId(
  userId: string,
  folder: string,
  openDocumentId: string,
) {
  let folderDocuments: { id: string }[] = [];
  if (folder === 'all') {
    folderDocuments = await getDocumentList(userId);
  }
  else if (folder === 'shared') {
    folderDocuments = await getSharedDocumentList(userId);
  }
  else {
    folderDocuments = await listFolderDocuments(userId, folder);
  }

  const isOpenDocumentListed = folderDocuments
    .some(({ id }) => id === openDocumentId);

  if (folderDocuments.length === 0 || isOpenDocumentListed) {
    return openDocumentId;
  }

  return folderDocuments[0].id;
}

/**
 * The document the link to a folder opens: the one worked on last in
 * it, or in all documents when it holds none or is not the user's. An
 * account without a document gets its first one, so somebody new who
 * follows an invite lands in the folder as well.
 */
export async function getFolderDocumentId(
  user: Pick<User, 'id' | 'hasSubscription'>,
  folderId: string,
) {
  const recent = await getRecentDocument(user.id, folderId);

  if (recent) {
    return recent.id;
  }

  return getLatestDocumentId(user);
}

/**
 * The documents of a folder other than all documents and the shared
 * ones, which the navigation lists anyway.
 */
async function listFolderDocuments(
  userId: string,
  folder: string,
): Promise<NavigationDocument[]> {
  if (folder === 'deleted') {
    const deleted = await getDeletedDocumentList(userId);

    return deleted.map(document => ({ ...document, isOwner: true }));
  }

  return isDocumentFolder(folder) ? [] : await getDocumentRows(userId, folder);
}

/**
 * A free account may have `FREE_FOLDER_LIMIT` folders of its own at a
 * time, so deleting one frees a place again. A folder others are in too
 * does not count.
 */
export function hasReachedFolderLimit(
  user: Pick<User, 'hasSubscription'>,
  folderCount: number,
) {
  return !user.hasSubscription && folderCount >= FREE_FOLDER_LIMIT;
}

export enum CreateFolderError {
  LimitReached,
}

export type CreateFolderResult
  = [CreateFolderError] | [null, NavigationFolder];

/**
 * Creates a folder of the user's own. Names need not be unique, the id
 * tells folders apart.
 */
export async function createFolder(
  user: Pick<User, 'id' | 'hasSubscription'>,
  name: string,
): Promise<CreateFolderResult> {
  const folderCount = user.hasSubscription
    ? 0
    : await countOwnFolders(user.id);

  if (hasReachedFolderLimit(user, folderCount)) {
    return [CreateFolderError.LimitReached];
  }

  const folder = await transaction(async (tx) => {
    const row = await createFolderRow(
      { userId: user.id, name: name.trim() },
      tx,
    );

    if (row) {
      await incrementDailyStat('foldersCreated', 1, tx);
    }

    return row;
  });

  if (!folder) {
    throw new Error('Could not create the folder');
  }

  return [null, {
    id: folder.id,
    name: folder.name,
    isShared: false,
    hasInvites: false,
    count: 0,
  }];
}

/** Renames one of the user's folders, undefined when it is not theirs. */
export async function renameFolder(
  user: { id: string },
  folderId: string,
  name: string,
): Promise<Pick<NavigationFolder, 'id' | 'name'> | undefined> {
  const folder = await renameFolderRow({
    id: folderId,
    userId: user.id,
    name: name.trim(),
  });

  return folder && { id: folder.id, name: folder.name };
}

export enum MoveDocumentError {
  NotFound,
}

export type MoveDocumentResult = [MoveDocumentError] | [null];

/**
 * Files a document of the user's in one of their folders, or takes it
 * out of its folder with `null`. In a folder it belongs to every member,
 * so each of them moves it, and whoever takes it out is the only one it
 * belongs to from then on: the others lose it at once. A document shared
 * with them stays where its owner keeps it, and a deleted one cannot
 * move.
 */
export async function moveDocument(
  documentId: string,
  user: { id: string },
  folderId: string | null,
): Promise<MoveDocumentResult> {
  const folder = folderId === null
    ? null
    : await getUserFolder(user.id, folderId);

  if (folder === undefined) {
    return [MoveDocumentError.NotFound];
  }

  const document = await getOwnedDocument(documentId, user.id);

  if (!document) {
    return [MoveDocumentError.NotFound];
  }

  const targetFolderId = folder?.id ?? null;

  if (document.folderId === targetFolderId) {
    return [null];
  }

  const fromFolder = document.folderId === null
    ? undefined
    : await getUserFolder(user.id, document.folderId);
  const moved = await setDocumentFolder({
    documentId,
    userId: user.id,
    folderId: targetFolderId,
  });

  if (!moved) {
    return [MoveDocumentError.NotFound];
  }

  if (fromFolder?.isShared) {
    closeDocumentConnections({ documentId, keepUserId: user.id });
  }

  return [null];
}

/**
 * Deletes a folder the user is the only member of along with its
 * documents, which go to Deleted like a document deleted on its own.
 * Undefined when the folder is not theirs, or when others are in it, who
 * would lose it: they leave it instead (`removeFolderMember`).
 */
export async function deleteFolder(user: { id: string }, folderId: string) {
  const folder = await getUserFolder(user.id, folderId);

  if (!folder || folder.isShared) {
    return undefined;
  }

  const deleted = await transaction(async (tx) => {
    // Before the folder, whose deletion takes the documents out of it.
    const documents = await softDeleteFolderDocuments(folderId, user.id, tx);

    for (const document of documents) {
      await clearDeletedDocument(document.id, tx);
    }

    const folder = await deleteFolderRow({ id: folderId, userId: user.id }, tx);

    if (!folder) {
      return undefined;
    }

    await incrementDailyStat('foldersDeleted', 1, tx);

    return { documentIds: documents.map(document => document.id) };
  });

  deleted?.documentIds.forEach((documentId) => {
    closeDocumentConnections({ documentId });
  });

  return deleted;
}

/**
 * Takes a member out of a folder, which every member may do to any of
 * them and to themselves (leaving). They lose the folder's documents at
 * once: their live connections close and their pins go. The documents
 * stay for the others, and those that point at the member's account pass
 * to whoever has been in the folder longest. Undefined when the user or
 * the member is not in the folder, or when the member is the only one,
 * who deletes the folder instead.
 */
export async function removeFolderMember(
  user: { id: string },
  folderId: string,
  memberId: string,
) {
  const folder = await getUserFolder(user.id, folderId);

  if (!folder) {
    return undefined;
  }

  const documentIds = await transaction(
    tx => takeOutOfFolder(folderId, memberId, tx),
  );

  if (!documentIds) {
    return undefined;
  }

  documentIds.forEach((documentId) => {
    closeDocumentConnections({ documentId, userId: memberId });
  });

  return { documentIds };
}

export interface FolderPerson {
  /** The id of their place in the folder, not of their account. */
  id: string;
  name: string | null;
  email: string;
  /** True until the invited address has opened the folder. */
  pending: boolean;
  /** The one asking, who leaves the folder rather than being removed. */
  isSelf: boolean;
}

/**
 * The people of a folder for its share dialog: the members, whoever has
 * been in it longest first, then the addresses invited to it. Undefined
 * when the user is not in the folder.
 */
export async function listFolderPeople(
  user: { id: string },
  folderId: string,
): Promise<FolderPerson[] | undefined> {
  const folder = await getUserFolder(user.id, folderId);

  if (!folder) {
    return undefined;
  }

  const rows = await getFolderPeople(folderId);
  const people = await Promise.all(rows.map(async (row) => {
    if (row.userId === null) {
      return {
        id: row.id,
        name: null,
        email: row.email ?? '',
        pending: true,
        isSelf: false,
      };
    }

    const account = await getUser(row.userId);

    if (!account) {
      return undefined;
    }

    return {
      id: row.id,
      name: account.name,
      email: account.email,
      pending: false,
      isSelf: account.id === user.id,
    };
  }));

  return people.filter(person => person !== undefined);
}

export type InviteToFolderResult
  = [InviteError] | [null, { email: string }];

export interface InviteToFolderInput {
  folderId: string;
  user: User;
  email: string;
}

/**
 * Invites somebody to a folder by e-mail, which every member may do on
 * the paid plan. It works like the invite to a document
 * (`inviteCollaborator`) and counts toward the same daily limit. The
 * address is no member until whoever signs in with it opens the folder
 * (`acceptFolderInvite`).
 */
export async function inviteToFolder(
  input: InviteToFolderInput,
): Promise<InviteToFolderResult> {
  const { folderId, user } = input;
  const email = normalizeEmail(input.email);
  const folder = await getUserFolder(user.id, folderId);

  if (!folder) {
    return [InviteError.PermissionDenied];
  }

  const refusal = await checkInvite(user, email);

  if (refusal !== undefined) {
    return [refusal];
  }

  const invitee = await getUserByEmail(email);
  const memberIds = await getFolderMemberIds(folderId);
  const isMember = invitee !== undefined && memberIds.includes(invitee.id);

  if (isMember) {
    return [InviteError.AlreadyInvited];
  }

  const invite = await insertFolderInvite({ folderId, email });

  if (!invite) {
    return [InviteError.AlreadyInvited];
  }

  await queueEmail({
    template: EmailTemplate.FolderInvite,
    input: {
      to: { email },
      inviteId: invite.id,
      folderId,
      folderName: folder.name,
      inviterName: user.name ?? user.email,
      inviterId: user.id,
    },
  });

  return [null, { email }];
}

/**
 * Makes the user a member of a folder their address is invited to,
 * which is what opening the link of the invite does. Returns whether
 * they are in the folder afterwards.
 */
export async function acceptFolderInvite(
  user: Pick<User, 'id' | 'email'>,
  folderId: string,
) {
  const folder = await getUserFolder(user.id, folderId);

  if (folder) {
    return true;
  }

  const member = await acceptFolderInviteRow({
    folderId,
    email: normalizeEmail(user.email),
    userId: user.id,
  });

  return member !== undefined;
}

/**
 * Takes somebody out of a folder's people: a member the way
 * `removeFolderMember` does, an invite nobody accepted yet by deleting
 * it. Every member may, on any plan. A member somebody else took out
 * is told so by e-mail. Returns whether somebody was removed.
 */
export async function removeFolderPerson(
  user: Pick<User, 'id' | 'name' | 'email'>,
  folderId: string,
  personId: string,
) {
  const folder = await getUserFolder(user.id, folderId);
  const person = await getFolderPerson(folderId, personId);

  if (!folder || !person) {
    return false;
  }

  if (person.userId === null) {
    const invite = await deleteFolderInvite({ folderId, id: personId });

    return invite !== undefined;
  }

  const removed = await removeFolderMember(user, folderId, person.userId);

  if (!removed) {
    return false;
  }

  const member = await getUser(person.userId);
  const leftOnTheirOwn = person.userId === user.id;

  if (member && !leftOnTheirOwn) {
    await queueEmail({
      template: EmailTemplate.FolderRemoval,
      input: {
        to: { email: member.email },
        memberRowId: person.id,
        folderName: folder.name,
        removerName: user.name ?? user.email,
        removerId: user.id,
      },
    });
  }

  return true;
}

/** Whether the user is a member of a folder others are in too. */
export async function isInSharedFolder(userId: string) {
  const folders = await getUserFolders(userId);

  return folders.some(folder => folder.isShared);
}

/**
 * The database side of taking a member out of a folder. Returns the
 * folder's documents, whose connections of the member the caller closes
 * after the commit, or undefined when nobody was taken out.
 */
async function takeOutOfFolder(
  folderId: string,
  memberId: string,
  tx: Transaction,
) {
  const removed = await removeFolderMemberRow(
    { folderId, userId: memberId },
    tx,
  );

  if (!removed) {
    return undefined;
  }

  await reassignFolderDocuments({
    folderId,
    fromUserId: memberId,
    toUserId: removed.longestMemberId,
  }, tx);
  await deleteFolderPins({ folderId, userId: memberId }, tx);

  return getFolderDocumentIds(folderId, tx);
}

/**
 * Takes an account that is deleted out of every folder others are in
 * too, inside the deletion's transaction, which is the same as leaving
 * each of them: the documents stay for the others, and signing in again
 * does not bring the folders back. Returns the documents of those
 * folders for `closeAccountConnections`.
 */
export async function leaveSharedFolders(userId: string, tx: Transaction) {
  const folders = await getUserFolders(userId, tx);
  const sharedFolders = folders.filter(folder => folder.isShared);
  const leftDocumentIds: string[] = [];

  for (const folder of sharedFolders) {
    const documentIds = await takeOutOfFolder(folder.id, userId, tx);

    leftDocumentIds.push(...documentIds ?? []);
  }

  return leftDocumentIds;
}

/**
 * A document belongs to whoever created it and to every member of the
 * folder it is filed in.
 */
function isOwnedBy(document: DocumentAccessInfo, viewer?: DocumentViewer) {
  if (!viewer) {
    return false;
  }

  return document.userId === viewer.id || document.isFolderMember;
}

/**
 * A deleted document only still exists for its owner, and the documents
 * of a deleted account for nobody until the account is restored.
 */
function isGone(document: DocumentAccessInfo, viewer?: DocumentViewer) {
  return document.ownerDeletedAt !== null
    || (document.deletedAt !== null && !isOwnedBy(document, viewer));
}

/** An invite the viewer has not opened the document on yet. */
function isPendingInvite(
  collaborator: DocumentForViewer['collaborator'],
): collaborator is NonNullable<DocumentForViewer['collaborator']> {
  return collaborator?.source === 'invite' && collaborator.acceptedAt === null;
}

/** The viewer was invited by e-mail, whether or not they accepted yet. */
function isInvited(document: DocumentAccessInfo) {
  return document.collaborator?.source === 'invite';
}

function hasAccess(document: DocumentAccessInfo, viewer?: DocumentViewer) {
  return isOwnedBy(document, viewer)
    || isInvited(document)
    || document.linkShared;
}

/**
 * An invited person may do what the owner set for them, and everybody else
 * but the owner is here through the link, so the link access is what
 * decides for them. A deleted document is read-only for the owner too.
 * Both the loader and the live connection go through this, so the editor
 * never invites an edit the live server would drop.
 */
function isReadOnlyFor(document: DocumentAccessInfo, viewer?: DocumentViewer) {
  if (document.deletedAt !== null) {
    return true;
  }

  if (isOwnedBy(document, viewer)) {
    return false;
  }

  if (isInvited(document)) {
    return document.collaborator?.access === 'view';
  }

  return document.linkAccess === 'view';
}

/**
 * A free account may own `FREE_DOCUMENT_LIMIT` documents at a time. The
 * deleted ones do not count, so deleting one frees a place again, and
 * neither do the ones in a shared folder, so a new one there is never
 * over the limit.
 */
export function hasReachedDocumentLimit(
  user: Pick<User, 'hasSubscription'>,
  ownedDocumentCount: number,
  folder?: Pick<NavigationFolder, 'isShared'>,
) {
  if (user.hasSubscription || folder?.isShared) {
    return false;
  }

  return ownedDocumentCount >= FREE_DOCUMENT_LIMIT;
}

export enum CreateDocumentError {
  LimitReached,
}

export type CreateDocumentResult
  = [CreateDocumentError] | [null, { id: string }];

/**
 * Creates a document of the user's own, filed in `folder` when that names
 * one of their folders. Anything else, like All Docs or a folder that is
 * gone, leaves it in no folder, so it still shows under All Docs.
 */
export async function createDocument(
  user: Pick<User, 'id' | 'hasSubscription'>,
  folder?: string,
): Promise<CreateDocumentResult> {
  const userFolder = folder && !isDocumentFolder(folder)
    ? await getUserFolder(user.id, folder)
    : undefined;
  const ownedDocumentCount = user.hasSubscription
    ? 0
    : await countOwnedDocuments(user.id);

  if (hasReachedDocumentLimit(user, ownedDocumentCount, userFolder)) {
    return [CreateDocumentError.LimitReached];
  }

  const document = await transaction(async (tx) => {
    const row = await createDocumentRow(
      { userId: user.id, folderId: userFolder?.id ?? null },
      tx,
    );
    await incrementDailyStat('documentsCreated', 1, tx);

    return row;
  });

  return [null, { id: document.id }];
}

/**
 * The document the user worked on last, or a fresh one for a user
 * without any: the subscription settings and the checkout live over a
 * document, so the addresses that open them from outside start here.
 */
export async function getLatestDocumentId(
  user: Pick<User, 'id' | 'hasSubscription'>,
) {
  const [latest] = await getDocumentList(user.id);
  if (latest) {
    return latest.id;
  }

  const [error, document] = await createDocument(user);
  if (error !== null) {
    throw new Error('A user without documents is below the document limit');
  }

  return document.id;
}

const PURGE_BATCH_SIZE = 100;

/**
 * Hard deletes documents that were soft deleted before the given date, a
 * batch per transaction. The files are the one step a rollback cannot
 * undo, so each batch locks its documents, deletes the rows and only then
 * the files, right before the commit: a failure in either rolls the rows
 * back and the next run tries the batch again, and the files of a
 * document never go while its rows could still stay. Deleting a file that
 * is gone already succeeds, so a retry after files went halfway finishes
 * the job. The daily stat comes last because its row is shared with every
 * sign-up and new document, which should not wait on the bucket.
 */
export async function purgeDeletedDocuments(before: Date) {
  let deletedCount = 0;

  while (true) {
    const batchSize = await transaction(async (tx) => {
      const ids
        = await getDocumentIdsDeletedBefore(before, PURGE_BATCH_SIZE, tx);
      const assets = await getDocumentAssets(ids, tx);
      const purgedCount = await hardDeleteDocuments(ids, tx);

      await deleteObjects(assets.map(asset => asset.storageKey));
      await incrementDailyStat('documentsDeleted', purgedCount, tx);

      return ids.length;
    });

    deletedCount += batchSize;

    if (batchSize < PURGE_BATCH_SIZE) {
      return deletedCount;
    }
  }
}

/**
 * Closes every live connection to the documents of an account that was
 * just deleted, everybody's on its own documents and its own on the
 * documents of others, the ones of the shared folders it left with the
 * deletion included, so nobody keeps editing what is gone for them.
 */
export async function closeAccountConnections(
  userId: string,
  leftDocumentIds: string[],
) {
  const [ownedIds, collaboratingIds] = await Promise.all([
    getOwnedDocumentIds(userId),
    getCollaboratingDocumentIds(userId),
  ]);

  for (const documentId of ownedIds) {
    closeDocumentConnections({ documentId });
  }

  for (const documentId of [...collaboratingIds, ...leftDocumentIds]) {
    closeDocumentConnections({ documentId, userId });
  }
}

/**
 * The document side of purging an account, inside the purge's transaction:
 * takes it out of the folders others are in too, should it still be in
 * one, so their documents stay, hard deletes every document that is left
 * to it (deleted or not, with their images' rows, invites, connections
 * and pins), drops it from the documents of others, removes its pins and
 * forgets it uploaded the images it added there. Returns the storage
 * keys of the deleted images, whose files the caller deletes right before
 * the commit, like `purgeDeletedDocuments` does.
 */
export async function deleteAccountDocuments(
  user: Pick<User, 'id' | 'email'>,
  tx: Transaction,
) {
  await leaveSharedFolders(user.id, tx);

  const ids = await getOwnedDocumentIds(user.id, tx);
  const assets = await getDocumentAssets(ids, tx);
  const deletedCount = await hardDeleteDocuments(ids, tx);

  await deleteUserCollaborators({ userId: user.id, email: user.email }, tx);
  await deleteUserPins(user.id, tx);
  await detachUserAssets(user.id, tx);

  return {
    deletedCount,
    storageKeys: assets.map(asset => asset.storageKey),
  };
}

export enum AddImageError {
  NotFound,
  PermissionDenied,
  TooLarge,
  UnsupportedType,
}

export interface AddImageInput {
  documentId: string;
  viewer?: DocumentViewer;
  file: File;
}

export interface AddedImage {
  id: string;
  width: number;
  height: number;
}

export type AddImageResult = [AddImageError] | [null, AddedImage];

/**
 * Stores an image somebody dropped or pasted into a document. Only
 * somebody who may edit the document may add to it, and the image is
 * stored processed (see `processImage`), never as uploaded.
 */
export async function addImage(input: AddImageInput): Promise<AddImageResult> {
  const { documentId, viewer, file } = input;
  const access = await getLiveAccess(documentId, viewer);

  if (!access) {
    return [AddImageError.NotFound];
  }

  if (access.readOnly) {
    return [AddImageError.PermissionDenied];
  }

  if (file.size > MAX_ASSET_UPLOAD_BYTES) {
    return [AddImageError.TooLarge];
  }

  const image = await processImage(new Uint8Array(await file.arrayBuffer()));

  if (!image) {
    return [AddImageError.UnsupportedType];
  }

  const id = randomUUID();
  const storageKey = `documents/${documentId}/${id}.webp`;

  await putObject({
    key: storageKey,
    body: image.data,
    contentType: IMAGE_CONTENT_TYPE,
  });

  await createDocumentAsset({
    id,
    documentId,
    userId: viewer?.id,
    storageKey,
    contentType: IMAGE_CONTENT_TYPE,
    byteSize: image.data.byteLength,
    width: image.width,
    height: image.height,
  });

  return [null, { id, width: image.width, height: image.height }];
}

export enum CopyImageError {
  NotFound,
  PermissionDenied,
}

export interface CopyImageInput {
  documentId: string;
  viewer?: DocumentViewer;
  /** Where the image is served from in the document it was pasted from. */
  src: string;
}

export type CopyImageResult = [CopyImageError] | [null, AddedImage];

/**
 * Copies an image pasted from another document into this one, so each
 * document keeps owning its files: the image stays for whoever may open
 * this document, and goes when this document is purged, not the other
 * one. Only somebody who may edit this document and open the other one
 * may copy.
 */
export async function copyImage(
  input: CopyImageInput,
): Promise<CopyImageResult> {
  const { documentId, viewer, src } = input;
  const access = await getLiveAccess(documentId, viewer);

  if (!access) {
    return [CopyImageError.NotFound];
  }

  if (access.readOnly) {
    return [CopyImageError.PermissionDenied];
  }

  const source = parseAssetSrc(src);
  const asset = source && await getDocumentAsset(source.assetId);

  if (
    !asset
    || asset.documentId !== source.documentId
    || !await getLiveAccess(asset.documentId, viewer)
  ) {
    return [CopyImageError.NotFound];
  }

  const id = randomUUID();
  const storageKey = `documents/${documentId}/${id}.webp`;

  await copyObject(asset.storageKey, storageKey);

  await createDocumentAsset({
    id,
    documentId,
    userId: viewer?.id,
    storageKey,
    contentType: asset.contentType,
    byteSize: asset.byteSize,
    width: asset.width,
    height: asset.height,
  });

  return [null, { id, width: asset.width, height: asset.height }];
}

export enum OpenAssetError {
  NotFound,
}

export interface StreamedAsset {
  contentType: string;
  byteSize: number;
  body: ReadableStream<Uint8Array>;
}

export interface SignedAsset {
  url: string;
  /** How long, in seconds, a browser may keep redirecting to `url`. */
  maxAge: number;
}

export type OpenAsset = StreamedAsset | SignedAsset;

export type OpenAssetResult = [OpenAssetError] | [null, OpenAsset];

/**
 * An asset is for whoever may open its document, by the same rules as the
 * document itself, and only under that document. Anybody else is told it
 * does not exist, whether it does or not.
 */
export async function openAsset(
  documentId: string,
  assetId: string,
  viewer?: DocumentViewer,
): Promise<OpenAssetResult> {
  const [asset, access] = await Promise.all([
    getDocumentAsset(assetId),
    getLiveAccess(documentId, viewer),
  ]);

  if (!asset || asset.documentId !== documentId || !access) {
    return [OpenAssetError.NotFound];
  }

  const { cdn } = getConfig().storage;

  if (cdn) {
    return [null, signAssetUrl(asset.storageKey, cdn)];
  }

  const body = await getObjectStream(asset.storageKey);

  if (!body) {
    return [OpenAssetError.NotFound];
  }

  return [null, {
    contentType: asset.contentType,
    byteSize: asset.byteSize,
    body,
  }];
}

/**
 * A URL of the object on the CDN that loads until the end of the window
 * after the current one (see `SIGNED_ASSET_URL_WINDOW_SECONDS`), and may be
 * redirected to until the current one ends.
 */
export function signAssetUrl(
  storageKey: string,
  cdn: NonNullable<Config['storage']['cdn']>,
  now = Date.now(),
): SignedAsset {
  const window = SIGNED_ASSET_URL_WINDOW_SECONDS;
  const seconds = Math.floor(now / 1000);
  const windowEnd = (Math.floor(seconds / window) + 1) * window;

  const url = new URL(storageKey, cdn.url);

  return {
    url: signBunnyUrl(url, cdn.tokenKey, windowEnd + window),
    maxAge: windowEnd - seconds,
  };
}
