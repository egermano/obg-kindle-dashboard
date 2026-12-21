import type { Storage } from "../../apps/durable/src/contracts.ts";

// Test double only. Production has no in-memory/filesystem persistence adapter.
export class MemoryStorage implements Storage {
  values = new Map<string, unknown>();
  alarm: number | null = null;
  private queue = Promise.resolve();
  async get<T>(key: string) { return structuredClone(this.values.get(key)) as T | undefined; }
  async put<T>(key: string, value: T) { this.values.set(key, structuredClone(value)); }
  async delete(key: string) { return this.values.delete(key); }
  async list<T>({ prefix }: { prefix: string }) {
    return new Map([...this.values.entries()].filter(([key]) => key.startsWith(prefix))
      .sort(([a], [b]) => a.localeCompare(b))) as Map<string, T>;
  }
  async getAlarm() { return this.alarm; }
  async setAlarm(time: number) { this.alarm = time; }
  async transaction<T>(callback: (tx: Storage) => Promise<T>): Promise<T> {
    const previous = this.queue;
    let release!: () => void;
    this.queue = new Promise<void>((resolve) => { release = resolve; });
    await previous;
    const tx = new MemoryStorage();
    tx.values = structuredClone(this.values);
    tx.alarm = this.alarm;
    try {
      const result = await callback(tx);
      this.values = tx.values;
      this.alarm = tx.alarm;
      return result;
    } finally { release(); }
  }
}
