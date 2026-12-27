import { BarChart3, Boxes, FolderKanban, Receipt, ShoppingCart, Truck, Users, UserSquare2, Wallet, type Icon } from "@/components/ui/icons";
import styles from "@/components/landing/landing.module.css";

/* Everything AIBOS does, all of it in view at once. Each line is something
   the product does today; plan limits are on the pricing page. */
const FEATURES: { icon: Icon; name: string; text: string }[] = [
  { icon: Users, name: "Customers and sales", text: "Follow every deal, send a quote, and turn it into an order when the customer accepts online." },
  { icon: Receipt, name: "Invoices", text: "Send invoices with your logo, repeat the monthly ones, and see who owes you and for how long." },
  { icon: Boxes, name: "Stock", text: "Know what each branch has, scan barcodes with your phone, and get a warning before you run out." },
  { icon: ShoppingCart, name: "Buying", text: "Order from suppliers, book their bills, and see what you owe and by when." },
  { icon: Truck, name: "Deliveries", text: "The driver opens the delivery note on a phone, and the customer signs for it on the screen." },
  { icon: Wallet, name: "Accounting", text: "Import your bank statement, match it to your invoices, and read your profit and your balance sheet." },
  { icon: UserSquare2, name: "People and payroll", text: "Leave, payslips, PAYE and UIF for every employee, with the figures SARS asks for." },
  { icon: FolderKanban, name: "Projects and support", text: "Give work to a person with a due date, and keep every customer problem in one place." },
  { icon: BarChart3, name: "Reports", text: "Six months side by side, profit for every branch, and a plain list of what needs you." },
];

export function FeatureGrid() {
  return (
    <ul className={styles.grid}>
      {FEATURES.map((f) => (
        <li key={f.name} className={styles.card}>
          <span className={styles.cardIc} aria-hidden>
            <f.icon />
          </span>
          <h3 className={styles.cardT}>{f.name}</h3>
          <p className={styles.cardD}>{f.text}</p>
        </li>
      ))}
    </ul>
  );
}
