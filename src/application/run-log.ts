import type { RunKind, RunLogEntry } from '@shared';

export class RunLog {
  private entries: RunLogEntry[] = [];
  private seq = 0;

  record(kind: RunKind, data: Omit<RunLogEntry, 'id' | 'at' | 'kind'>): void {
    this.entries.unshift({ id: String(++this.seq), kind, at: new Date().toISOString(), ...data });
    if (this.entries.length > 50) this.entries.length = 50;
  }

  recent(limit = 30): RunLogEntry[] {
    return this.entries.slice(0, Math.max(1, limit));
  }
}
