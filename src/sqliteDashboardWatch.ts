import type { TAbstractFile, Vault } from "obsidian";

const POLL_DELAY = 5_000;
const EVENTS_DEBOUNCE = 200;

export function watchSqliteDashboard(
  vault: Pick<Vault, "adapter" | "on" | "offref">,
  getPath: () => string | null,
  read: () => Promise<boolean>,
) {
  let stopped = false;
  let queued = false;
  let forced = false;
  let reading: Promise<void> | undefined;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  let lastStamp: string | undefined;
  let lastReadOk = false;

  async function drain() {
    while (queued && !stopped) {
      const force = forced;
      queued = false;
      forced = false;

      const path = getPath();
      let stamp: string | undefined;
      try {
        const stat = path === null ? null : await vault.adapter.stat(path);
        stamp = stat ? JSON.stringify([path, stat.mtime, stat.ctime, stat.size]) : JSON.stringify([path, null]);
      } catch {
        // If metadata cannot be read, try the actual snapshot instead.
      }
      if (stopped) return;
      if (!force && lastReadOk && stamp !== undefined && stamp === lastStamp) continue;
      lastStamp = stamp;
      try { lastReadOk = await read(); }
      catch { lastReadOk = false; }
    }
  }

  function request(force = false): Promise<void> {
    if (stopped) return Promise.resolve();
    queued = true;
    forced ||= force;
    if (!reading) {
      reading = drain().finally(() => {
        reading = undefined;
        if (queued && !stopped) void request();
      });
    }
    return reading;
  }

  const fileChanged = (file: TAbstractFile, oldPath?: string) => {
    const path = getPath();
    if (path === null || (file.path !== path && oldPath !== path)) return;
    if (debounce !== undefined) clearTimeout(debounce);
    debounce = setTimeout(() => {
      debounce = undefined;
      return request(true);
    }, EVENTS_DEBOUNCE);
  };

  const subscriptions = [
    vault.on("create", fileChanged),
    vault.on("modify", fileChanged),
    vault.on("delete", fileChanged),
    vault.on("rename", fileChanged),
  ];
  // Binary files synced by external tools may not emit an Obsidian event.
  // Compare metadata, not the database contents, on unchanged polls.
  const poll = setInterval(() => request(), POLL_DELAY);
  const initial = request(true);

  return {
    initial,
    stop() {
      if (stopped) return;
      stopped = true;
      if (debounce !== undefined) clearTimeout(debounce);
      clearInterval(poll);
      for (const subscription of subscriptions) vault.offref(subscription);
    },
  };
}
