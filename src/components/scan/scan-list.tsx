"use client";

import { useState } from "react";
import { dropDraft, useKeepDraft, useOldDraft } from "@/components/offline/keep-draft";
import { findByCode, type Scannable } from "@/lib/barcode";
import { roundQty } from "@/lib/quantity";

export type ScanProduct = Scannable & { unitPrice: number; stock: number };
export type Scanned = { product: ScanProduct; quantity: number };

/** What was scanned so far, the last one on top. */
export function useScanList(products: ScanProduct[], draft: string) {
  const [items, setItems] = useState<Scanned[]>([]);
  const old = useOldDraft<{ id: string; quantity: number }[]>(draft);
  const [asked, setAsked] = useState(false);
  useKeepDraft(draft, items.length > 0 ? items.map((i) => ({ id: i.product.id, quantity: i.quantity })) : null);
  /** What is left from an earlier visit, until something is done with it. */
  const waiting = !asked && items.length === 0 && old?.length ? old : null;
  function goOn() {
    setItems((old ?? []).flatMap((o) => {
      const product = products.find((p) => p.id === o.id);
      return product ? [{ product, quantity: o.quantity }] : [];
    }));
    setAsked(true);
  }
  /** Empties the screen, not what is kept. */
  function leave() {
    setItems([]);
    setAsked(false);
  }
  function clear() {
    setItems([]);
    setAsked(true);
    dropDraft(draft);
  }
  const [message, setMessage] = useState<{ good: boolean; text: string; unknown?: string } | null>(null);

  /** One more of whatever this code is. Weighed goods add the weight on the label. */
  function add(code: string): boolean {
    const hit = findByCode(code, products);
    if (!hit) {
      setMessage({ good: false, text: `${code.trim()} is not a product yet.`, unknown: code.trim() });
      return false;
    }
    addProduct(hit.product, hit.quantity);
    return true;
  }
  function addProduct(product: ScanProduct, quantity = 1) {
    setMessage({ good: true, text: product.name });
    setItems((list) => {
      const old = list.find((i) => i.product.id === product.id);
      return [{ product, quantity: roundQty((old?.quantity ?? 0) + quantity) }, ...list.filter((i) => i.product.id !== product.id)];
    });
  }
  function setQuantity(id: string, quantity: number) {
    setItems((list) => list.map((i) => (i.product.id === id ? { ...i, quantity } : i)));
  }
  function remove(id: string) {
    if (items.length === 1) return clear();
    setItems((list) => list.filter((i) => i.product.id !== id));
  }
  return { items, message, setMessage, add, addProduct, setQuantity, remove, clear, leave, waiting, goOn };
}
