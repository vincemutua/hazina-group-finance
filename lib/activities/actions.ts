"use server";

// Activities (requirements §4.1, §4.5): create, edit, delete, participants, close and reopen.
// Each action re-checks the session and calls the activities service.

import { refresh } from "next/cache";
import { getDb } from "@/db";
import { requireUser } from "@/lib/auth/session";
import {
  addExpectedParticipants,
  closeActivity,
  createActivity,
  deleteActivity,
  expectRegisteredMembers,
  reopenActivity,
  setParticipantStatus,
  updateActivity,
  type ActivityInput,
} from "@/lib/services/activities";
import { attempt, type Result } from "@/lib/services/result";

async function run<T extends object>(what: string, fn: (db: Awaited<ReturnType<typeof getDb>>) => Promise<T>): Promise<Result<T>> {
  await requireUser();
  const db = await getDb();
  const result = await attempt(what, () => fn(db));
  if (result.ok) refresh();
  return result;
}

/** Create (id null) or edit an activity. */
export async function saveActivity(id: number | null, input: ActivityInput) {
  return run("saveActivity", (db) => (id == null ? createActivity(db, input) : updateActivity(db, id, input)));
}

export async function removeActivity(id: number) {
  return run("removeActivity", (db) => deleteActivity(db, id));
}

export async function closeActivityNow(id: number) {
  return run("closeActivity", (db) => closeActivity(db, id));
}

export async function reopenActivityNow(id: number) {
  return run("reopenActivity", (db) => reopenActivity(db, id));
}

export async function addExpected(activityId: number, memberIds: number[]) {
  return run("addExpected", (db) => addExpectedParticipants(db, activityId, memberIds));
}

export async function addRegisteredMembers(activityId: number) {
  return run("addRegisteredMembers", (db) => expectRegisteredMembers(db, activityId));
}

export async function setParticipant(activityId: number, memberId: number, status: "expected" | "withdrawn") {
  return run("setParticipant", (db) => setParticipantStatus(db, activityId, memberId, status));
}
