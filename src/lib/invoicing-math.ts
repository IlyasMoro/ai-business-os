export function computeInvoiceSubtotal(items: { quantity: number; unitPrice: number }[]): number {
  return items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
}

export function computeInvoiceTax(subtotal: number, taxRate: number): number {
  return subtotal * (taxRate / 100);
}

export function computeInvoiceTotal(
  items: { quantity: number; unitPrice: number }[],
  taxRate = 0
): number {
  const subtotal = computeInvoiceSubtotal(items);
  // To the cent: what the customer pays is what the books hold.
  return Math.round((subtotal + computeInvoiceTax(subtotal, taxRate) + Number.EPSILON) * 100) / 100;
}
