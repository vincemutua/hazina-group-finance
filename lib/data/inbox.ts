import "server-only";
import { loadInbox } from "./inbox-core";
import { rows } from "./sql";

/** The "To sort" inbox with suggestions. Every read goes through `rows` (signed-in only). */
export function getInbox() {
  return loadInbox(rows);
}
