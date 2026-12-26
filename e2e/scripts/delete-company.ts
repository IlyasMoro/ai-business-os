import "dotenv/config";
import { removeCompanies } from "../../src/lib/company-removal";
import { db } from "../../src/lib/db";

const name = process.argv[2];

(async () => {
  if (!name) return;

  const companies = await db.company.findMany({ where: { name }, select: { id: true } });
  const companyIds = companies.map((c) => c.id);
  if (companyIds.length === 0) return;

  await db.$transaction((tx) => removeCompanies(tx, companyIds), { timeout: 60_000 });
})().finally(() => db.$disconnect());
