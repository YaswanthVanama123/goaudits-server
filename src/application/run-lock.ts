import type { RunKind } from '@shared';

export interface RunState {
  kind: RunKind;
  startedAt: string;
  by?: string;
}

export class RunLock {
  private current: RunState | null = null;

  get(): RunState | null {
    return this.current;
  }

  tryAcquire(kind: RunKind, by?: string): boolean {
    if (this.current) return false;
    this.current = { kind, startedAt: new Date().toISOString(), by };
    return true;
  }

  release(): void {
    this.current = null;
  }
}
