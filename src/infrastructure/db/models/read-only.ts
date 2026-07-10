import type { Schema } from 'mongoose';

export function makeReadOnly(schema: Schema): void {
  const deny = (): never => {
    throw new Error('read-only reference collection: writes are owned by the inventory app');
  };
  const writeHooks = [
    'save',
    'insertMany',
    'updateOne',
    'updateMany',
    'findOneAndUpdate',
    'findOneAndReplace',
    'replaceOne',
    'deleteOne',
    'deleteMany',
    'findOneAndDelete',
  ];
  const s = schema as unknown as { pre(event: string, fn: () => never): void };
  for (const hook of writeHooks) s.pre(hook, deny);
}
