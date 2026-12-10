"use server";

import { z } from "zod";
import { closeEvent, createEvent, setBudget, deleteEvent, postponeEvent, reopenEvent, restoreEvent, cancelEvent, updateEvent } from "@/lib/services/events";
import { budgetSchema, eventSchema, postponeSchema, type BudgetForm, type EventForm } from "@/lib/validation/schemas";
import { runAction } from "./run";

const idOnly = z.object({ id: z.number().int().positive() });

export async function createEventAction(input: EventForm) {
  return runAction(eventSchema, input, async (db, v) => ({ id: (await createEvent(db, v)).id }));
}

export async function updateEventAction(id: number, input: EventForm) {
  return runAction(eventSchema, input, async (db, v) => ({ id: (await updateEvent(db, id, v)).id }));
}

export async function postponeEventAction(id: number, input: z.input<typeof postponeSchema>) {
  return runAction(postponeSchema, input, async (db, v) => {
    await postponeEvent(db, id, v.eventDate);
    return { id };
  });
}

/** Cancel, restore, delete, close or reopen. */
const stateSchema = idOnly.extend({ to: z.enum(["cancel", "restore", "delete", "close", "reopen"]) });

export async function eventStateAction(input: z.input<typeof stateSchema>) {
  return runAction(stateSchema, input, async (db, v) => {
    switch (v.to) {
      case "cancel":
        await cancelEvent(db, v.id);
        return { id: v.id };
      case "restore":
        await restoreEvent(db, v.id);
        return { id: v.id };
      case "delete":
        await deleteEvent(db, v.id);
        return { id: v.id };
      case "close":
        await closeEvent(db, v.id);
        return { id: v.id };
      case "reopen":
        await reopenEvent(db, v.id);
        return { id: v.id };
    }
  });
}

export async function setBudgetAction(id: number, input: BudgetForm) {
  return runAction(budgetSchema, input, (db, v) => setBudget(db, id, v.rows));
}
