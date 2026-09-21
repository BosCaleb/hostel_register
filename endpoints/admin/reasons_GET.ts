import superjson from "superjson";
import { db } from "../../helpers/db";
import type { AdminReason, OutputType } from "./reasons_GET.schema";

export async function handle(request: Request) {
  try {
    const rows = await db
      .selectFrom("reasons")
      .leftJoin("movements", "movements.reasonId", "reasons.id")
      .groupBy([
        "reasons.id",
        "reasons.label",
        "reasons.description",
        "reasons.notifyParents",
        "reasons.expectedMinutes",
        "reasons.sortOrder",
        "reasons.isActive",
      ])
      .orderBy("reasons.isActive", "desc")
      .orderBy("reasons.sortOrder", "asc")
      .orderBy("reasons.label", "asc")
      .select(({ fn }) => [
        "reasons.id",
        "reasons.label",
        "reasons.description",
        "reasons.notifyParents",
        "reasons.expectedMinutes",
        "reasons.sortOrder",
        "reasons.isActive",
        fn.count<string>("movements.id").as("usageCount"),
      ])
      .execute();

    const reasons: AdminReason[] = rows.map((r) => ({
      id: r.id,
      label: r.label,
      description: r.description,
      notifyParents: r.notifyParents,
      expectedMinutes: r.expectedMinutes,
      sortOrder: r.sortOrder,
      isActive: r.isActive,
      usageCount: Number(r.usageCount ?? 0),
    }));

    return new Response(superjson.stringify({ reasons } satisfies OutputType));
  } catch (error) {
    console.error("admin/reasons_GET failed", error);
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "Could not load reasons." }),
      { status: 500 },
    );
  }
}