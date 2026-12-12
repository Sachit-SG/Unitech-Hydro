import "server-only";
import { ValidationError } from "@/lib/validation-error";
import { createShareholderCrypto } from "./shareholder-crypto.mjs";
const service = createShareholderCrypto(() => new ValidationError("Shareholder service is temporarily unavailable.", 503));
export async function shareholderFingerprint(value: string): Promise<string> { return service.shareholderFingerprint(value); }
export async function sealShareholderDetails(id: string, details: object): Promise<string> { return service.sealShareholderDetails(id, details); }
export async function openShareholderDetails(id: string, sealed: string): Promise<unknown> { return service.openShareholderDetails(id, sealed); }
