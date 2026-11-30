import type { JobDefinition } from '../job';
import { deleteWebhookEventsReceivedBefore } from '~/repos/creem-webhook-event';
import { DAY_MS } from '~/constants/time';

const KEEP_WEBHOOK_EVENTS_FOR = 30 * DAY_MS;

export const cleanUpOldCreemWebhookEvents: JobDefinition = {
  name: 'clean-up-old-creem-webhook-events',
  schedule: '0 4 * * *',
  run: async () => {
    const before = new Date(Date.now() - KEEP_WEBHOOK_EVENTS_FOR);
    const deletedCount = await deleteWebhookEventsReceivedBefore(before);

    console.log(
      `🧹 Deleted ${deletedCount} Creem webhook events older than 30 days`,
    );
  },
};
