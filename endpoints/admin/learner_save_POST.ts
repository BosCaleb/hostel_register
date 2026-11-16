import superjson from "superjson";
import { db } from "../../helpers/db";
import { normalizePhone } from "../../helpers/normalizePhone";
import { pickHostel, requireSchool } from "../../helpers/auth";
import { schema, type OutputType } from "./learner_save_POST.schema";

export async function handle(request: Request) {
  const me = await requireSchool(request);
  if (me instanceof Response) return me;
  try {
    const json = superjson.parse(await request.text());
    const input = schema.parse(json);

    // A parent who can't be reached defeats the point, so validate before saving.
    const guardians = input.guardians.map((g) => {
      const phone = normalizePhone(g.phone);
      if (!phone) {
        throw new Error(
          `"${g.phone}" is not a usable mobile number for ${g.name}. Use 082 555 0112 or +27 82 555 0112.`,
        );
      }
      return { ...g, phone };
    });

    const values = {
      code: input.code,
      firstName: input.firstName,
      lastName: input.lastName,
      grade: input.grade ?? null,
      house: input.house || null,
      fingerprintId: input.fingerprintId || null,
      isActive: input.isActive,
      updatedAt: new Date(),
      // An existing learner stays in their hostel unless another one is chosen.
      ...(input.hostelId != null || !input.id ? { hostelId: pickHostel(me, input.hostelId) } : {}),
    };

    const learnerId = await db.transaction().execute(async (trx) => {
      let id: number;

      if (input.id) {
        const updated = await trx
          .updateTable("learners")
          .set(values)
          .where("id", "=", input.id)
          .where("hostelId", "in", me.hostelIds)
          .returning("id")
          .executeTakeFirst();
        if (!updated) throw new Error("That learner no longer exists.");
        id = updated.id;
      } else {
        const created = await trx
          .insertInto("learners")
          .values({ ...values, hostelId: pickHostel(me, input.hostelId) })
          .returning("id")
          .executeTakeFirstOrThrow();
        id = created.id;
      }

      const existing = await trx
        .selectFrom("guardians")
        .where("learnerId", "=", id)
        .select("id")
        .execute();

      const keptIds = guardians.map((g) => g.id).filter((x): x is number => typeof x === "number");
      const removed = existing.filter((e) => !keptIds.includes(e.id)).map((e) => e.id);

      if (removed.length > 0) {
        await trx.deleteFrom("guardians").where("id", "in", removed).execute();
      }

      for (const guardian of guardians) {
        if (guardian.id) {
          await trx
            .updateTable("guardians")
            .set({
              name: guardian.name,
              relationship: guardian.relationship || null,
              phone: guardian.phone,
              receivesSms: guardian.receivesSms,
            })
            .where("id", "=", guardian.id)
            .where("learnerId", "=", id)
            .execute();
        } else {
          await trx
            .insertInto("guardians")
            .values({
              learnerId: id,
              name: guardian.name,
              relationship: guardian.relationship || null,
              phone: guardian.phone,
              receivesSms: guardian.receivesSms,
            })
            .execute();
        }
      }

      return id;
    });

    return new Response(superjson.stringify({ id: learnerId } satisfies OutputType));
  } catch (error) {
    console.error("admin/learner_save_POST failed", error);
    const message = error instanceof Error ? error.message : "Could not save that learner.";
    const friendly = message.includes("learners_code_key")
      ? "Another learner already uses that code."
      : message.includes("learners_fingerprint_id_key")
        ? "Another learner is already linked to that fingerprint id."
        : message;
    return new Response(superjson.stringify({ error: friendly }), { status: 400 });
  }
}