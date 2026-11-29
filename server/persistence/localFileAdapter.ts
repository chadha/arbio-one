import fs from 'fs';
import path from 'path';

export interface PersistenceSnapshot {
  schemaVersion: number;
  savedAt: string;
  data: Record<string, unknown>;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STATE_FILE = path.join(DATA_DIR, 'arbio-state.json');

/**
 * Durable local transactional snapshot adapter.
 * Persists operational state atomically (write temp + rename) across server restarts
 * while client-side Firebase Firestore syncs authenticated user records.
 */
export class LocalTransactionalPersistence {
  private readonly filePath: string;
  private readonly disabled: boolean;

  constructor(filePath = STATE_FILE) {
    this.filePath = filePath;
    this.disabled = process.env.ARBIO_DISABLE_FILE_PERSISTENCE === 'true';
  }

  public load<T>(): T | null {
    if (this.disabled) return null;
    try {
      if (!fs.existsSync(this.filePath)) return null;
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as PersistenceSnapshot;
      if (!parsed || parsed.schemaVersion !== 2 || !parsed.data) {
        return null;
      }
      return parsed.data as T;
    } catch (err) {
      console.warn('[Persistence] Failed to read local snapshot, using seed:', err);
      return null;
    }
  }

  public save(data: Record<string, unknown>): void {
    if (this.disabled) return;
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const snapshot: PersistenceSnapshot = {
        schemaVersion: 2,
        savedAt: new Date().toISOString(),
        data,
      };
      const tmpPath = `${this.filePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(snapshot, null, 2), 'utf8');
      fs.renameSync(tmpPath, this.filePath);
    } catch (err) {
      console.warn('[Persistence] Failed to write local snapshot:', err);
    }
  }

  public clear(): void {
    if (this.disabled) return;
    try {
      if (fs.existsSync(this.filePath)) {
        fs.unlinkSync(this.filePath);
      }
    } catch {
      // Ignore cleanup errors
    }
  }
}

export const localPersistence = new LocalTransactionalPersistence();
