import type { JobDefinition } from '../job';
import { DELETED_DOCUMENT_RETENTION_DAYS } from '~/constants/document';
import { purgeDeletedDocuments as purge } from '~/services/document';
import { DAY_MS } from '~/constants/time';

const RETENTION = DELETED_DOCUMENT_RETENTION_DAYS * DAY_MS;

/**
 * Makes good on what the delete dialog promises: a document stays in
 * Deleted for the retention period and is then gone for good.
 */
export const purgeDeletedDocuments: JobDefinition = {
  name: 'purge-deleted-documents',
  schedule: '0 4 * * *',
  run: async () => {
    const before = new Date(Date.now() - RETENTION);
    const deletedCount = await purge(before);

    console.log(`🧹 Purged ${deletedCount} deleted documents`);
  },
};
