/**
 * Automatic review checks shown to staff. They advise; only a duplicate DMAT on an
 * approved record blocks approval, because the database refuses that anyway.
 */
export type CheckLevel = "ok" | "warn" | "fail";
export type ReviewCheck = { key: string; label: string; level: CheckLevel; detail: string };
export type OtherRecord = { name: string; status: string; archived: boolean };

const describe = (r: OtherRecord) => `${r.name} (${r.archived ? `archived, was ${r.status}` : r.status})`;

export function ageOn(dob: string, today: string): number {
  const [by, bm, bd] = dob.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

export function reviewChecks(input: { dob: string; today: string; sameDmat: OtherRecord[]; samePhone: OtherRecord[] }): { checks: ReviewCheck[]; blocksApproval: boolean } {
  // An archived record that was approved still holds its DMAT: the database's approved-only
  // unique index ignores archiving, so approval would fail until it is deleted.
  const approvedDmat = input.sameDmat.find((r) => r.status === "approved");
  const checks: ReviewCheck[] = [];
  checks.push(approvedDmat
    ? { key: "dmat", label: "DMAT / BOID unique", level: "fail", detail: `Already approved for ${describe(approvedDmat)}. One DMAT can only have one approved record${approvedDmat.archived ? "; delete the archived record first" : ""}.` }
    : input.sameDmat.length
      ? { key: "dmat", label: "DMAT / BOID unique", level: "warn", detail: `Also on ${input.sameDmat.map(describe).join(", ")}. Could be a resubmission.` }
      : { key: "dmat", label: "DMAT / BOID unique", level: "ok", detail: "Not used by any other submission" });
  checks.push(input.samePhone.length
    ? { key: "phone", label: "Phone unique", level: "warn", detail: `Also on ${input.samePhone.map(describe).join(", ")}. Could be family; check.` }
    : { key: "phone", label: "Phone unique", level: "ok", detail: "Not used by any other submission" });
  const age = ageOn(input.dob, input.today);
  checks.push(age >= 16
    ? { key: "age", label: "Age believable", level: "ok", detail: `${age} years` }
    : { key: "age", label: "Age believable", level: "fail", detail: `${age} years old. Check the date of birth with the shareholder.` });
  return { checks, blocksApproval: !!approvedDmat };
}
