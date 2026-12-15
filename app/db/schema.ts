import { sql } from 'drizzle-orm';
import { pgTable, boolean, date, integer, timestamp, uuid, text, bytea, jsonb, uniqueIndex, index, check } from 'drizzle-orm/pg-core';
import {
  DEFAULT_DOCUMENT_LINK_ACCESS,
  type DocumentAccess,
  type DocumentCollaboratorSource,
  type DocumentLinkAccess,
  type DocumentReportReason,
} from '~/constants/document';

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name'),
  email: text('email').notNull(),
  newsletter: boolean('newsletter').default(false),
  onboarded: boolean('onboarded').default(false),
  hasSubscription: boolean('has_subscription').notNull().default(false),
  creemCustomerId: text('creem_customer_id'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  // The user asked to delete the account: it is signed out and hidden
  // until it is purged `DELETED_ACCOUNT_RETENTION_DAYS` later, unless the
  // user signs in again before, which clears it.
  deletedAt: timestamp('deleted_at'),
}, table => [
  uniqueIndex('users_email_idx').on(table.email),
  uniqueIndex('users_creem_customer_id_idx').on(table.creemCustomerId),
  index('users_deleted_at_idx').on(table.deletedAt),
]);

export const otps = pgTable('otps', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull(),
  canonicalEmail: text('canonical_email').notNull(),
  codeHash: text('code_hash').notNull(),
  attempts: integer('attempts').notNull().default(0),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  expiresAt: timestamp('expires_at').notNull().default(sql`(CURRENT_TIMESTAMP + INTERVAL '15 minutes')`),
  usedAt: timestamp('used_at'),
  userId: uuid('user_id').references(() => users.id),
}, table => [
  index('otps_user_id_idx').on(table.userId),
  index('otps_canonical_email_idx').on(table.canonicalEmail),
  index('otps_expires_at_idx').on(table.expiresAt),
]);

/*
 * A pending change of a user's address: the code is sent to the new
 * address and the user row only picks it up once the code is verified.
 */
export const emailChangeRequests = pgTable('email_change_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id),
  email: text('email').notNull(),
  canonicalEmail: text('canonical_email').notNull(),
  codeHash: text('code_hash').notNull(),
  attempts: integer('attempts').notNull().default(0),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  expiresAt: timestamp('expires_at').notNull().default(sql`(CURRENT_TIMESTAMP + INTERVAL '15 minutes')`),
  usedAt: timestamp('used_at'),
}, table => [
  index('email_change_requests_user_id_idx').on(table.userId),
  index('email_change_requests_canonical_email_idx')
    .on(table.canonicalEmail),
  index('email_change_requests_expires_at_idx').on(table.expiresAt),
]);

export const sessions = pgTable('sessions', {
  id: uuid('id').primaryKey().defaultRandom(),
  tokenHash: text('token_hash').notNull().unique(),
  userAgent: text('user_agent'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  expiresAt: timestamp('expires_at').notNull().default(sql`(CURRENT_TIMESTAMP + INTERVAL '180 days')`),
  userId: uuid('user_id').notNull().references(() => users.id),
}, table => [
  index('sessions_user_id_idx').on(table.userId),
  index('sessions_expires_at_idx').on(table.expiresAt),
]);

export const documents = pgTable('documents', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: text('title'),
  content: bytea('content'),
  // The document is published to anyone with the link; `linkAccess` is
  // what the link lets them do. Says nothing about the people invited by
  // e-mail, who have access whether or not the link is on.
  linkShared: boolean('link_shared').notNull().default(false),
  linkAccess: text('link_access')
    .$type<DocumentLinkAccess>()
    .notNull()
    .default(DEFAULT_DOCUMENT_LINK_ACCESS),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  deletedAt: timestamp('deleted_at'),
  userId: uuid('user_id').notNull().references(() => users.id),
  // The folder it is filed in, at most one, whose members all own the
  // document like the one who created it. Deleting the folder
  // soft deletes its documents first (`deleteFolder`), so only a document
  // that was deleted already is left in no folder by it.
  folderId: uuid('folder_id')
    .references(() => folders.id, { onDelete: 'set null' }),
}, table => [
  index('documents_user_id_idx').on(table.userId),
  index('documents_folder_id_idx').on(table.folderId),
]);

export const subscriptions = pgTable('subscriptions', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id),
  creemSubscriptionId: text('creem_subscription_id').notNull(),
  creemCustomerId: text('creem_customer_id').notNull(),
  creemProductId: text('creem_product_id').notNull(),
  status: text('status').notNull(),
  currentPeriodStart: timestamp('current_period_start'),
  currentPeriodEnd: timestamp('current_period_end'),
  canceledAt: timestamp('canceled_at'),
  priceAmount: integer('price_amount'),
  priceCurrency: text('price_currency'),
  billingPeriod: text('billing_period'),
  // Creem's own updated_at; webhooks can arrive out of order and a stale
  // event must not overwrite a newer state (see repos/subscription.ts).
  creemUpdatedAt: timestamp('creem_updated_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
}, table => [
  uniqueIndex('subscriptions_creem_subscription_id_idx')
    .on(table.creemSubscriptionId),
  index('subscriptions_user_id_idx').on(table.userId),
]);

// Every received webhook event, keyed by Creem's event id so a redelivery
// is detected, with the raw payload kept for debugging and replay.
export const creemWebhookEvents = pgTable('creem_webhook_events', {
  id: text('id').primaryKey(),
  eventType: text('event_type').notNull(),
  payload: jsonb('payload').notNull(),
  receivedAt: timestamp('received_at').notNull().defaultNow(),
  processedAt: timestamp('processed_at'),
});

/*
 * Who may open a document besides its owner. `source` says which of the
 * two kinds a row is rather than leaving it to be read off the other
 * columns: a `link` row is somebody who followed the link while signed in
 * (`user_id` only, and what they may do is the document's link access),
 * an `invite` row is an address the owner invited (`email` and `access`
 * set). An invite starts without a `user_id` and gets one the first time
 * the invited address opens the document, which is what `accepted_at`
 * records. The checks below hold each kind to its own shape.
 */
export const documentCollaborators = pgTable('document_collaborators', {
  id: uuid('id').primaryKey().defaultRandom(),
  documentId: uuid('document_id').notNull().references(() => documents.id),
  source: text('source').$type<DocumentCollaboratorSource>().notNull(),
  userId: uuid('user_id').references(() => users.id),
  email: text('email'),
  access: text('access').$type<DocumentAccess>(),
  acceptedAt: timestamp('accepted_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
}, table => [
  uniqueIndex('document_collaborators_document_id_user_id_idx')
    .on(table.documentId, table.userId),
  uniqueIndex('document_collaborators_document_id_email_idx')
    .on(table.documentId, table.email),
  index('document_collaborators_user_id_idx').on(table.userId),
  index('document_collaborators_document_id_idx').on(table.documentId),
  check(
    'document_collaborators_source_check',
    sql`${table.source} IN ('link', 'invite')`,
  ),
  check(
    'document_collaborators_link_shape_check',
    sql`${table.source} <> 'link' OR (${table.userId} IS NOT NULL AND ${table.email} IS NULL AND ${table.access} IS NULL)`,
  ),
  check(
    'document_collaborators_invite_shape_check',
    sql`${table.source} <> 'invite' OR (${table.email} IS NOT NULL AND ${table.access} IS NOT NULL)`,
  ),
  check(
    'document_collaborators_accepted_invite_check',
    sql`${table.acceptedAt} IS NULL OR (${table.source} = 'invite' AND ${table.userId} IS NOT NULL)`,
  ),
]);

/*
 * One row per e-mail the app has tried to send, keyed by the idempotency
 * key of the send so the same e-mail is never sent twice — the key also
 * rides along to Lettermint, which rejects the duplicate on its side.
 * See app/constants/email.ts for how the keys are built.
 */
export const emailLogs = pgTable('email_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  idempotencyKey: text('idempotency_key').notNull(),
  template: text('template').notNull(),
  email: text('email').notNull(),
  subject: text('subject').notNull(),
  status: text('status').notNull(),
  // Lettermint's id for the message, the join key for anything that later
  // wants to ask the provider what became of it.
  providerMessageId: text('provider_message_id'),
  error: text('error'),
  sentAt: timestamp('sent_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  userId: uuid('user_id').references(() => users.id),
}, table => [
  uniqueIndex('email_logs_idempotency_key_idx').on(table.idempotencyKey),
  index('email_logs_user_id_idx').on(table.userId),
  index('email_logs_email_idx').on(table.email),
  index('email_logs_created_at_idx').on(table.createdAt),
]);

/*
 * A file somebody added to a document, kept in object storage under
 * `storage_key`. Belongs to the document rather than to whoever uploaded
 * it: access follows the document's sharing, and it goes when the document
 * is purged. `user_id` is empty for somebody editing through the link
 * while signed out. `width` and `height` are the stored image's own size,
 * which lets the editor reserve its box before it loads.
 */
export const documentAssets = pgTable('document_assets', {
  id: uuid('id').primaryKey().defaultRandom(),
  documentId: uuid('document_id').notNull().references(() => documents.id),
  userId: uuid('user_id').references(() => users.id),
  storageKey: text('storage_key').notNull(),
  contentType: text('content_type').notNull(),
  byteSize: integer('byte_size').notNull(),
  width: integer('width').notNull(),
  height: integer('height').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, table => [
  uniqueIndex('document_assets_storage_key_idx').on(table.storageKey),
  index('document_assets_document_id_idx').on(table.documentId),
  index('document_assets_user_id_idx').on(table.userId),
]);

/*
 * A document somebody pinned to the top of their navigation. Pins belong
 * to a person, not to the document: pinning a shared document pins it for
 * nobody else. The navigation lists the pinned ones by `pinned_at`.
 */
export const documentPins = pgTable('document_pins', {
  id: uuid('id').primaryKey().defaultRandom(),
  documentId: uuid('document_id').notNull().references(() => documents.id),
  userId: uuid('user_id').notNull().references(() => users.id),
  pinnedAt: timestamp('pinned_at').notNull().defaultNow(),
}, table => [
  uniqueIndex('document_pins_user_id_document_id_idx')
    .on(table.userId, table.documentId),
  index('document_pins_document_id_idx').on(table.documentId),
]);

/*
 * A folder people keep documents in. It belongs to its members
 * (`folder_members`), who all own it alike. `created_by` is who created
 * it, and empty once that account is purged.
 */
export const folders = pgTable('folders', {
  id: uuid('id').primaryKey().defaultRandom(),
  createdBy: uuid('created_by')
    .references(() => users.id, { onDelete: 'set null' }),
  name: text('name').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
}, table => [
  index('folders_created_by_idx').on(table.createdBy),
]);

/*
 * Who a folder belongs to, and who is invited to it. Every folder has at
 * least one member, the one who created it, and nobody but its members
 * sees it. An invite is a row with the invited `email` and no `user_id`:
 * it becomes a member when that address opens the folder, which is what
 * `accepted_at` records. Only a row with a `user_id` is a member.
 */
export const folderMembers = pgTable('folder_members', {
  id: uuid('id').primaryKey().defaultRandom(),
  folderId: uuid('folder_id')
    .notNull()
    .references(() => folders.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').references(() => users.id),
  email: text('email'),
  acceptedAt: timestamp('accepted_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, table => [
  uniqueIndex('folder_members_folder_id_user_id_idx')
    .on(table.folderId, table.userId),
  uniqueIndex('folder_members_folder_id_email_idx')
    .on(table.folderId, table.email),
  index('folder_members_user_id_idx').on(table.userId),
  check(
    'folder_members_member_or_invite_check',
    sql`${table.userId} IS NOT NULL OR ${table.email} IS NOT NULL`,
  ),
]);

/*
 * A report somebody sent about a document they can open but do not own,
 * kept for `DOCUMENT_REPORT_RETENTION_DAYS` as the record of what was
 * reported and what we were told; the e-mail to our inbox is only the
 * notice. Both references are set null rather than blocking the purge of
 * the document or the deletion of the reporter's account.
 */
export const documentReports = pgTable('document_reports', {
  id: uuid('id').primaryKey().defaultRandom(),
  documentId: uuid('document_id')
    .references(() => documents.id, { onDelete: 'set null' }),
  userId: uuid('user_id')
    .references(() => users.id, { onDelete: 'set null' }),
  reason: text('reason').$type<DocumentReportReason>().notNull(),
  details: text('details'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, table => [
  index('document_reports_document_id_idx').on(table.documentId),
  index('document_reports_user_id_idx').on(table.userId),
  index('document_reports_created_at_idx').on(table.createdAt),
]);

/*
 * How many accounts and documents were created and deleted on a UTC day,
 * which is all the history that is left once a row is hard deleted. Only
 * aggregate counts: never add anything that points at a person or a
 * document. A document counts as deleted when it is purged, not when it
 * goes to the Deleted view, because only the purge cannot be undone.
 */
export const dailyStats = pgTable('daily_stats', {
  date: date('date', { mode: 'string' }).primaryKey(),
  accountsCreated: integer('accounts_created').notNull().default(0),
  accountsDeleted: integer('accounts_deleted').notNull().default(0),
  documentsCreated: integer('documents_created').notNull().default(0),
  documentsDeleted: integer('documents_deleted').notNull().default(0),
  foldersCreated: integer('folders_created').notNull().default(0),
  foldersDeleted: integer('folders_deleted').notNull().default(0),
});
