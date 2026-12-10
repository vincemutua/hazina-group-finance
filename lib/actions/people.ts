"use server";

import { createPerson, updatePerson } from "@/lib/services/people";
import { createRegistration } from "@/lib/services/events";
import { personSchema, registrationSchema, type PersonForm, type RegistrationForm } from "@/lib/validation/schemas";
import { runAction } from "./run";

export async function createPersonAction(input: PersonForm) {
  return runAction(personSchema, input, async (db, v) => ({ id: (await createPerson(db, v)).id }));
}

export async function updatePersonAction(id: number, input: PersonForm) {
  return runAction(personSchema, input, async (db, v) => ({ id: (await updatePerson(db, id, v)).id }));
}

export async function createRegistrationAction(input: RegistrationForm) {
  return runAction(registrationSchema, input, async (db, v) => ({ id: (await createRegistration(db, v)).id }));
}
