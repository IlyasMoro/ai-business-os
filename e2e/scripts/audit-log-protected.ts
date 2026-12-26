import "dotenv/config";
import { db } from "../../src/lib/db";

/** Tries to rewrite history with full database access; both must be refused. */
async function main() {
  const company = await db.company.findFirstOrThrow({ where: { name: process.argv[2] }, select: { id: true } });
  const line = await db.changeLog.findFirstOrThrow({ where: { companyId: company.id }, select: { id: true } });
  for (const attempt of [() => db.changeLog.update({ where: { id: line.id }, data: { userName: "Someone else" } }), () => db.changeLog.delete({ where: { id: line.id } })]) {
    const refused = await attempt().then(
      () => false,
      () => true
    );
    if (!refused) throw new Error("The audit log could be changed.");
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
