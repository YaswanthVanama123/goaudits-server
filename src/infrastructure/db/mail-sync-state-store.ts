import type { MailSyncState, MailSyncStateStore } from '../../domain/ports';
import { MailSyncStateModel } from './models';

export class MongoMailSyncStateStore implements MailSyncStateStore {
  async get(mailbox: string): Promise<MailSyncState | null> {
    const doc = await MailSyncStateModel.findById(mailbox);
    if (!doc) return null;
    return {
      uidValidity: doc.uidValidity ?? undefined,
      lastUid: doc.lastUid ?? undefined,
    };
  }

  async set(mailbox: string, state: MailSyncState): Promise<void> {
    await MailSyncStateModel.findByIdAndUpdate(
      mailbox,
      { uidValidity: state.uidValidity, lastUid: state.lastUid },
      { upsert: true },
    );
  }
}
