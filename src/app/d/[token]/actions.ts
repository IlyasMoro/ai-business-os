"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { openNote, refreshNote } from "@/lib/delivery-sign";

/** The goods are in the car. Closing the delivery goes through
 * /api/deliveries/sign, so a signature can also be sent later. */
export async function startDelivery(token: string) {
  const note = await openNote(token);
  if (!("error" in note)) {
    await db.deliveryNote.updateMany({ where: { id: note.id, status: "READY" }, data: { status: "ON_ROAD" } });
    refreshNote(note);
  }
  revalidatePath(`/d/${token}`);
}
