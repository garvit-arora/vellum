import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { EXPANDED_ROLE_KITS } from "@/lib/role-bank";
import { readStore, upsertKit, type StoredKit } from "@/lib/store";

const CreateKitSchema = z.object({
  title: z.string().min(2).max(120),
  role: z.string().min(2).max(120),
  category: z.enum(["DSA", "System Design", "Hybrid"]),
  description: z.string().max(600).optional(),
  failureModeSeeds: z.array(z.string()).optional(),
});

export async function GET() {
  const store = await readStore();
  const seen = new Set(store.kits.map((k) => k.id));
  const merged = [
    ...store.kits,
    ...EXPANDED_ROLE_KITS.filter((k) => !seen.has(k.id)),
  ];
  return NextResponse.json({ kits: merged });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = CreateKitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid kit payload", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();
  const kit: StoredKit = {
    id: `kit-${Date.now().toString(36)}`,
    title: parsed.data.title.trim(),
    role: parsed.data.role.trim(),
    category: parsed.data.category,
    section: "last_updates",
    updatedLabel: "Draft saved",
    owner: "Hiring Pipeline",
    questionCount: 0,
    verificationStatus: "uninitialized",
    fairnessStatus: "pending",
    noveltyGateStatus: "pending",
    omegaMemoryId: null,
    latestRunId: null,
    failureModeSeeds: parsed.data.failureModeSeeds,
    description:
      parsed.data.description?.trim() ||
      "Role blueprint persisted locally. Run Azure OpenAI generation to synthesize a verified prompt and rubric.",
    createdAt: now,
  };

  await upsertKit(kit);
  return NextResponse.json({ kit }, { status: 201 });
}
