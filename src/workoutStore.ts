import type { TFile, TFolder, Vault } from "obsidian";
import { openCatalog } from "./catalogIds";
import { parseTmd, serializeTmd, TmdFile } from "./TmdParser";
import { decodeWorkout, encodeWorkout } from "./workoutJson";

const jsonPath = (path: string) => path.replace(/\.(t?md)$/i, ".json");
const format = (value: unknown) => JSON.stringify(value, null, 2) + "\n";
const conflict = () => new Error("Файлы тренировки изменились. Откройте тренировку заново.");

interface Snapshot {
  file: TFile;
  json: string;
  markdown: string;
  names: Map<number, string>;
}

// One queue per vault: rapid cell edits, duplicate and rename must see each
// other's results, including IDs allocated in the shared exercise catalog.
export class WorkoutStore {
  private queue = Promise.resolve();
  private sessions = new WeakMap<object, Snapshot>();

  constructor(private vault: Vault) {}

  private run<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(task);
    this.queue = result.then(() => {}, () => {});
    return result;
  }

  // Obsidian's built-in Duplicate command normally adds a numeric suffix.
  // Only trust the candidate if it is in the same folder and is a byte-for-byte copy.
  private async copySource(path: string, markdown: string) {
    const source = path.replace(/(?: \d+|\(d\))\.tmd$/i, ".tmd");
    const { adapter } = this.vault;
    if (source !== path && await adapter.exists(source) &&
        await adapter.exists(jsonPath(source)) && await adapter.read(source) === markdown) {
      return jsonPath(source);
    }
    return null;
  }

  private async read(file: TFile) {
    const { adapter } = this.vault;
    const markdown = await this.vault.read(file);
    const parsed = parseTmd(markdown);
    const path = jsonPath(file.path);
    const catalog = await openCatalog(adapter, file.path);
    const exists = await adapter.exists(path);
    const source = exists ? path : await this.copySource(file.path, markdown);
    if (!source && !parsed.exercises.length && file.extension === "tmd") {
      throw new Error("Не найден " + path + ". Проверьте синхронизацию или восстановите JSON из копии.");
    }
    const json = source ? await adapter.read(source) : format(encodeWorkout(parsed, catalog.idForName));
    const tmd = decodeWorkout(JSON.parse(json), catalog.nameForId, parsed.title, parsed.preamble);
    return { markdown, json, catalog, tmd, exists, imported: !source };
  }

  load(file: TFile, session: object) {
    return this.run(async () => {
      const { markdown, json, catalog, tmd, exists, imported } = await this.read(file);
      const path = jsonPath(file.path);
      await catalog.commit();
      if (!exists) {
        await this.vault.create(path, json);
      } else if (await this.vault.adapter.read(path) !== json) {
        throw conflict();
      }
      // Strip a legacy document only after its own import has been verified.
      // An existing companion may intentionally differ from an older .tmd.
      const header = imported ? serializeTmd(tmd) : markdown;
      if (header !== markdown) {
        if (await this.vault.adapter.read(path) !== json) throw conflict();
        await this.vault.process(file, current => {
          if (current !== markdown) throw conflict();
          return header;
        });
      }
      const names = new Map<number, string>();
      for (const { name } of tmd.exercises) names.set(catalog.idForName(name), name);
      this.sessions.set(session, { file, markdown: header, json, names });
      return tmd;
    });
  }

  save(file: TFile, tmd: TmdFile, session: object) {
    return this.run(async () => {
      const prev = this.sessions.get(session);
      if (!prev || prev.file !== file) throw conflict();
      const path = jsonPath(file.path);
      const { adapter } = this.vault;
      const catalog = await openCatalog(adapter, file.path);
      for (const [id, name] of prev.names) {
        if (catalog.nameForId(id) !== name) throw conflict();
      }
      const rows = encodeWorkout(tmd, catalog.idForName);
      const json = format(rows);
      const markdown = serializeTmd(tmd);
      if (await this.vault.read(file) !== prev.markdown || await adapter.read(path) !== prev.json) {
        throw conflict();
      }
      await catalog.commit();
      await adapter.process(path, current => {
        if (current !== prev.json) throw conflict();
        return json;
      });
      // Normal cell edits never rewrite the header file.
      prev.json = json;
      prev.names = new Map(rows.map(({ name_id }) => [name_id, catalog.nameForId(name_id)]));
      if (prev.markdown === markdown) return;
      await this.vault.process(file, current => {
        if (current !== prev.markdown) throw conflict();
        return markdown;
      });
      prev.markdown = markdown;
    });
  }

  rename(file: TFile, newPath: string) {
    return this.run(async () => {
      const { adapter } = this.vault;
      const from = jsonPath(file.path);
      const to = jsonPath(newPath);
      if (file.path === newPath) return;
      if (from === file.path || to === newPath ||
          from.slice(0, from.lastIndexOf("/") + 1) !== to.slice(0, to.lastIndexOf("/") + 1)) {
        throw new Error("Переименуйте тренировку в пределах её папки.");
      }
      if (await adapter.exists(newPath) || await adapter.exists(to) || await adapter.exists(to.slice(0, -5) + ".md")) {
        throw new Error("Тренировка или JSON с таким именем уже существует.");
      }
      await adapter.rename(from, to);
      try {
        await this.vault.rename(file, newPath);
      } catch (error) {
        await adapter.rename(to, from);
        throw error;
      }
    });
  }

  private async createPair(base: string, markdown: string, json: string) {
    const { adapter } = this.vault;
    let stem = base;
    for (let n = 1; await adapter.exists(stem + ".tmd") ||
         await adapter.exists(stem + ".md") || await adapter.exists(stem + ".json"); n++) {
      stem = base + " " + n;
    }
    const path = stem + ".json";
    const companion = await this.vault.create(path, json);
    try {
      return await this.vault.create(stem + ".tmd", markdown);
    } catch (error) {
      if (await adapter.read(path) === json) await this.vault.delete(companion);
      throw error;
    }
  }

  duplicate(file: TFile) {
    return this.run(async () => {
      const { tmd, json, catalog } = await this.read(file);
      await catalog.commit();
      const base = file.path.slice(0, -file.extension.length - 1);
      return this.createPair(base + "(d)", serializeTmd(tmd), json);
    });
  }

  create(folder: TFolder) {
    return this.run(async () => {
      const now = new Date();
      const date = [now.getDate(), now.getMonth() + 1, now.getFullYear() % 100]
        .map(n => String(n).padStart(2, "0")).join(".");
      return this.createPair((folder.path === "/" ? "" : folder.path + "/") + date, "", "[]\n");
    });
  }
}
