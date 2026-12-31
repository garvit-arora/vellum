import fs from "node:fs";
import path from "node:path";
import { getMongoDb } from "./mongodb";

const TOKENS_DIR = path.join(process.cwd(), ".data");
const TOKENS_PATH = path.join(TOKENS_DIR, "invite-tokens.json");

export interface InviteTokenRecord {
  token: string;
  kitId: string;
  candidateName: string;
  candidateEmail: string;
  round: number;
  createdAt: string;
  expired?: boolean;
  endedAt?: string;
  endReason?: string;
}

function readLocalTokens(): InviteTokenRecord[] {
  try {
    const raw = fs.readFileSync(TOKENS_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalTokens(list: InviteTokenRecord[]) {
  fs.mkdirSync(TOKENS_DIR, { recursive: true });
  fs.writeFileSync(TOKENS_PATH, JSON.stringify(list.slice(0, 1000), null, 2), "utf-8");
}

export async function saveInviteRecord(record: InviteTokenRecord): Promise<void> {
  // Always persist locally AND in MongoDB when configured
  const list = readLocalTokens();
  list.unshift(record);
  writeLocalTokens(list);

  const db = await getMongoDb();
  if (db) {
    try {
      await db
        .collection<InviteTokenRecord>("invite_tokens")
        .updateOne({ token: record.token }, { $set: record }, { upsert: true });
    } catch {
      // Local store still holds record
    }
  }
}

export async function findInviteRecord(
  token: string
): Promise<InviteTokenRecord | null> {
  const db = await getMongoDb();
  if (db) {
    try {
      const doc = await db
        .collection<InviteTokenRecord>("invite_tokens")
        .findOne({ token });
      if (doc) return doc;
    } catch {
      // Fall back to local
    }
  }
  return readLocalTokens().find((r) => r.token === token) ?? null;
}

export async function expireInviteRecord({
  token,
  kitId,
  reason = "interview_ended",
}: {
  token?: string;
  kitId?: string;
  reason?: string;
}): Promise<{ expired: boolean; endedAt: string; updatedCount: number }> {
  const now = new Date().toISOString();
  let updatedCount = 0;

  // 1. Update local store
  const list = readLocalTokens();
  const updated = list.map((rec) => {
    const matchesToken = Boolean(token && rec.token === token);
    const matchesKitOnly = Boolean(!token && kitId && rec.kitId === kitId && !rec.expired);
    if (matchesToken || matchesKitOnly) {
      updatedCount++;
      return {
        ...rec,
        expired: true,
        endedAt: now,
        endReason: reason,
      };
    }
    return rec;
  });

  // Even if token wasn't found locally (e.g. cold Render container restart),
  // insert a tombstone record so future verify requests ALWAYS reject this token!
  if (token && updatedCount === 0) {
    updated.unshift({
      token,
      kitId: kitId || "unknown",
      candidateName: "Unknown",
      candidateEmail: "expired@vellum.local",
      round: 1,
      createdAt: now,
      expired: true,
      endedAt: now,
      endReason: reason,
    });
    updatedCount = 1;
  }

  writeLocalTokens(updated);

  // 2. Update MongoDB (upsert tombstone if missing so expired state survives redeploys!)
  const db = await getMongoDb();
  if (db) {
    try {
      const col = db.collection<InviteTokenRecord>("invite_tokens");
      if (token) {
        await col.updateOne(
          { token },
          {
            $set: { expired: true, endedAt: now, endReason: reason },
            $setOnInsert: {
              token,
              kitId: kitId || "unknown",
              candidateName: "Unknown",
              candidateEmail: "expired@vellum.local",
              round: 1,
              createdAt: now,
            },
          },
          { upsert: true }
        );
      } else if (kitId) {
        await col.updateMany(
          { kitId, expired: { $ne: true } },
          { $set: { expired: true, endedAt: now, endReason: reason } }
        );
      }
    } catch {
      // Tombstone already written locally
    }
  }

  return { expired: updatedCount > 0 || Boolean(token), endedAt: now, updatedCount };
}
