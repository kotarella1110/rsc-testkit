import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { TransformResult } from "vite";

export const ENTRY_FORMAT_VERSION = 2;
const META_FILE = "_meta.json";

export type ResolveRecord = [source: string, importer: string, id: string | null];

// A file the transform read besides the module, with the hash of its contents (null when it was missing)
export type FileRecord = [file: string, hash: string | null];

export type CacheEntry = {
  version: number;
  key: string;
  id: string;
  url: string;
  file: string | null;
  code: string;
  map: TransformResult["map"];
  deps: string[] | undefined;
  dynamicDeps: string[] | undefined;
  ssr: boolean | undefined;
  resolves: ResolveRecord[];
  files: FileRecord[];
};

function temporaryPath(target: string) {
  return `${target}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`;
}

// Writing through rename keeps another Vitest process from reading a half-written file
async function atomicWriteFile(file: string, data: string) {
  const tmp = temporaryPath(file);
  try {
    await fs.promises.writeFile(tmp, data, "utf8");
    await fs.promises.rename(tmp, file);
  } finally {
    await fs.promises.rm(tmp, { force: true });
  }
}

// Keeps another Vitest process that shares the directory from writing into a directory being deleted
async function removeDirectory(directory: string) {
  const detached = temporaryPath(directory);
  try {
    await fs.promises.rename(directory, detached);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
    throw error;
  }
  await fs.promises.rm(detached, { recursive: true, force: true });
}

async function readJson<T>(file: string): Promise<T | undefined> {
  try {
    return JSON.parse(await fs.promises.readFile(file, "utf8")) as T;
  } catch {
    return undefined;
  }
}

export class CacheStore {
  private constructor(private readonly directory: string) {}

  static async open(directory: string, key: string) {
    const metaFile = path.join(directory, META_FILE);
    const current = (await readJson<{ key?: string }>(metaFile))?.key;
    if (current !== key) {
      if (current !== undefined) await removeDirectory(directory);
      await fs.promises.mkdir(directory, { recursive: true });
      await atomicWriteFile(metaFile, JSON.stringify({ key }));
    }
    return new CacheStore(directory);
  }

  private entryPath(key: string) {
    return path.join(this.directory, `${key}.json`);
  }

  // Broken entries and entries from another format version are deleted and treated as missing
  async read(key: string, id: string): Promise<CacheEntry | undefined> {
    const file = this.entryPath(key);
    let entry: CacheEntry;
    try {
      entry = JSON.parse(await fs.promises.readFile(file, "utf8")) as CacheEntry;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT")
        await fs.promises.rm(file, { force: true });
      return undefined;
    }
    if (
      entry.version !== ENTRY_FORMAT_VERSION ||
      entry.key !== key ||
      entry.id !== id ||
      typeof entry.code !== "string" ||
      !Array.isArray(entry.resolves) ||
      !Array.isArray(entry.files)
    ) {
      await fs.promises.rm(file, { force: true });
      return undefined;
    }
    return entry;
  }

  write(entry: CacheEntry) {
    return atomicWriteFile(this.entryPath(entry.key), JSON.stringify(entry));
  }
}
