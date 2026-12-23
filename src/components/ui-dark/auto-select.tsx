"use client";

import type { ComponentPropsWithRef } from "react";
import { Select } from "./input";

/** A dropdown that applies straight away: choosing sends its form, so no
 * "Show" button is needed. */
export function AutoSelect(props: ComponentPropsWithRef<"select">) {
  return <Select {...props} onChange={(e) => e.currentTarget.form?.requestSubmit()} />;
}
