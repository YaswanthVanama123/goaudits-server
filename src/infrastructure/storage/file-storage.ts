import { access, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, resolve } from 'node:path';
import type { FileStorage } from '../../domain/ports';

export class LocalFileStorage implements FileStorage {
  constructor(private readonly baseDir: string) {}

  async save(key: string, content: Buffer): Promise<string> {
    const path = resolve(this.baseDir, key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, content);
    return path;
  }

  async read(path: string): Promise<Buffer> {
    return readFile(this.resolvePath(path));
  }

  async exists(path: string): Promise<boolean> {
    try {
      await access(this.resolvePath(path));
      return true;
    } catch {
      return false;
    }
  }

  async delete(path: string): Promise<void> {
    await rm(this.resolvePath(path), { force: true });
  }

  private resolvePath(p: string): string {
    return isAbsolute(p) ? p : resolve(this.baseDir, p);
  }
}
