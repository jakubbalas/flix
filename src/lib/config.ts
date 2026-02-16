import fs from "node:fs";
import path from "node:path";

const defaultStorageDir = path.join(process.cwd(), "storage");
const configuredStorageDir = process.env.FLIX_STORAGE_DIR
  ? path.resolve(process.cwd(), process.env.FLIX_STORAGE_DIR)
  : defaultStorageDir;

const configuredDbPath = process.env.FLIX_DB_PATH
  ? path.resolve(process.cwd(), process.env.FLIX_DB_PATH)
  : path.join(configuredStorageDir, "flix.db");

export const appConfig = {
  storageDir: configuredStorageDir,
  mediaDir: path.join(configuredStorageDir, "media"),
  dbPath: configuredDbPath,
  recentLimit: Number.parseInt(process.env.FLIX_RECENT_LIMIT ?? "12", 10)
};

export function ensureStorageDirectories(): void {
  fs.mkdirSync(appConfig.storageDir, { recursive: true });
  fs.mkdirSync(appConfig.mediaDir, { recursive: true });
  fs.mkdirSync(path.dirname(appConfig.dbPath), { recursive: true });
}
