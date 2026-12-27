/* FAQ copy: product and privacy questions on the landing page, billing
   questions on the pricing page, so each question appears in one place. Keep answers factual: the
   privacy answer mirrors app/privacy/page.tsx, and the billing answers
   mirror how subscriptions work in lib/subscription-access.ts. The SARS
   answer mirrors app/dashboard/payroll/sars, the import answer
   lib/customer-import.ts and the branches answer lib/plans.ts. Public copy
   uses no hyphens. */

export type FaqItem = { q: string; a: string };

export const PRICING_FAQ: FaqItem[] = [
  {
    q: "Do I need a credit card for the trial?",
    a: "No. Create your workspace and use every module free for 14 days without entering any payment details.",
  },
  {
    q: "What happens after the 14 days?",
    a: "If you haven't subscribed, the dashboard pauses until you do. Nothing is deleted, and everything is exactly where you left it.",
  },
  {
    q: "Can I cancel anytime?",
    a: "Yes. Cancel yourself from the Billing page in your dashboard, with no calls or emails needed.",
  },
];

export const LANDING_FAQ: FaqItem[] = [
  {
    q: "Will the AI change anything on its own?",
    a: "Never. Every action it proposes waits for an owner or admin to approve it first.",
  },
  {
    q: "Does AIBOS work with SARS?",
    a: "It prepares what you need. After each paid payroll it adds up PAYE, UIF and SDL for your EMP201, to fill in on eFiling. For the yearly certificates it makes a file for SARS's own e@syFile program. AIBOS does not send anything to SARS by itself.",
  },
  {
    q: "Can I bring my customers over from another system?",
    a: "Yes. Owners and admins can import customers from a CSV file. AIBOS checks the file first and shows what will happen to each row, and skips anyone whose email is already on file.",
  },
  {
    q: "Can I use AIBOS with several branches?",
    a: "Yes. Growth covers up to 3 branches, and on Enterprise you choose how many. Each branch keeps its own stock, orders and invoices, you can move stock between branches, staff can be limited to their own branch, and Reports compares profit per branch side by side.",
  },
  {
    q: "Is my company's data private?",
    a: "Yes. It is kept separate from every other company, and we never sell it or use it to train AI models for other customers. When you ask the AI assistant something, only the relevant parts go to our AI provider to answer you.",
  },
  {
    q: "How do exports and backups work?",
    a: "Every plan includes both. Export any list as a CSV file, and as the owner download a full backup of your company's records in one file from Company settings, whenever you like. Keep a copy somewhere safe, for example once a month.",
  },
];
