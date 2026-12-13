import { objectInput, textInput, integerInput, uuidInput } from "@/lib/request-validation";
import { ValidationError } from "@/lib/validation-error";

export type ShareholderInput = {
  id: string; name: string; address: string; contact: string;
  citizenshipNumber: string; nidNumber: string; dmatNumber: string;
  dob: string; shares: number | null; publicConsent: boolean;
};

export function sanitizeShareholderInput(raw: unknown, today = new Date().toISOString().slice(0, 10)): ShareholderInput {
  const body = objectInput(raw);
  const id = uuidInput(textInput(body.requestId, "Submission reference", 36));
  const name = textInput(body.name, "Name", 120).replace(/\s+/g, " ");
  const address = textInput(body.address, "Address", 300).replace(/\s+/g, " ");
  const contact = textInput(body.contact, "Contact number", 30).replace(/[\s()-]/g, "");
  if (!/^\+?[0-9]{7,15}$/.test(contact)) throw new ValidationError("Enter a valid contact number (7–15 digits).");
  const citizenshipNumber = textInput(body.citizenshipNumber, "Citizenship number", 64);
  const nidNumber = textInput(body.nidNumber, "NID number", 64);
  const dmatNumber = textInput(body.dmatNumber, "DMAT number", 16);
  if (!/^\d{16}$/.test(dmatNumber)) throw new ValidationError("DMAT / BOID must contain 16 digits.");
  const dob = textInput(body.dob, "Date of birth", 10);
  const date = new Date(`${dob}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== dob || dob < "1900-01-01" || dob > today) {
    throw new ValidationError("Enter a valid date of birth in AD, between 1900 and today.");
  }
  const shares = body.shares === undefined || body.shares === null || body.shares === ""
    ? null : integerInput(body.shares, "Number of shares", 1, 2_147_483_647);
  if (body.processingConsent !== true) throw new ValidationError("Consent to processing is required.");
  if (typeof body.publicConsent !== "boolean") throw new ValidationError("Choose whether to publish your contact details.");
  return { id, name, address, contact, citizenshipNumber, nidNumber, dmatNumber, dob, shares, publicConsent: body.publicConsent };
}
