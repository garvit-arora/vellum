import fs from "node:fs";
import path from "node:path";
import { MongoClient, type Db } from "mongodb";

function getEnvLocal(name: string): string {
  try {
    const raw = fs.readFileSync(path.join(process.cwd(), ".env.local"), "utf-8");
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && m[1] === name) {
        return m[2].replace(/^["']|["']$/g, "").trim();
      }
    }
  } catch {
    // Fallback to process.env
  }
  return process.env[name]?.trim() ?? "";
}

const globalForMongo = globalThis as unknown as {
  __vellumMongoClient?: MongoClient;
  __vellumMongoDb?: Db;
  __vellumMongoUri?: string;
};

export function isMongoConfigured(): boolean {
  const uri = getEnvLocal("MONGODB_URI");
  return (
    uri.length > 0 &&
    (uri.startsWith("mongodb://") || uri.startsWith("mongodb+srv://")) &&
    !uri.includes("<db_password>")
  );
}

export async function getMongoDb(): Promise<Db | null> {
  if (!isMongoConfigured()) return null;
  const uri = getEnvLocal("MONGODB_URI");
  const dbName = getEnvLocal("MONGODB_DB") || "vellum";

  if (globalForMongo.__vellumMongoDb && globalForMongo.__vellumMongoUri === uri) {
    return globalForMongo.__vellumMongoDb;
  }

  try {
    const client = new MongoClient(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
    });
    await client.connect();
    const db = client.db(dbName);
    globalForMongo.__vellumMongoClient = client;
    globalForMongo.__vellumMongoDb = db;
    globalForMongo.__vellumMongoUri = uri;
    return db;
  } catch {
    return null;
  }
}
