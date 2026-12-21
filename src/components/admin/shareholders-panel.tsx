"use client";
import { useEffect, useState } from "react";
import { RegisterNamesPanel } from "@/components/admin/register-names-panel";
import type { ReviewCheck } from "@/lib/shareholder-checks";

type RegisterRow = { id: string; source_serial: number; name: string; linked_submission_id: string | null };
type Listed = { id: string; name: string; address: string; contact: string; public_consent: boolean; status: string; created_at: string; reviewed_at: string | null; archived_at: string | null; register_serial: number | null };
type Submission = Listed & {
  registerCandidates: RegisterRow[];
  details: { citizenshipNumber: string; nidNumber: string; dmatNumber: string; dob: string; shares: number | null };
  review: { checks: ReviewCheck[]; blocksApproval: boolean };
};
type View = "pending" | "approved" | "rejected" | "archived";
const VIEWS: { value: View; label: string }[] = [
  { value: "pending", label: "Waiting for review" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "archived", label: "Archived" },
];
const DELETE_WORD = "DELETE";
const buttonClass = "inline-flex min-h-10 items-center rounded-[4px] border border-cloud bg-white px-4 text-sm font-semibold text-brand-blue hover:bg-glacier-mist disabled:cursor-not-allowed disabled:opacity-50";
const primaryClass = "inline-flex min-h-10 items-center rounded-[4px] bg-brand-blue px-4 text-sm font-semibold text-white hover:bg-brand-blue-deep disabled:cursor-not-allowed disabled:opacity-50";
const dangerClass = "inline-flex min-h-10 items-center rounded-[4px] border border-status-fault/50 bg-white px-4 text-sm font-semibold text-[#B42318] hover:bg-status-fault/10 disabled:cursor-not-allowed disabled:opacity-50";
// Small text needs darker shades than the status tokens to meet 4.5:1 contrast on its tinted background.
const TONE = {
  ok: { text: "text-[#0F7A4F]", bg: "bg-status-operational/10", mark: "✓" },
  warn: { text: "text-[#7A5200]", bg: "bg-status-dev/15", mark: "!" },
  fail: { text: "text-[#B42318]", bg: "bg-status-fault/10", mark: "✗" },
} as const;
const day = (value: string | null) => (value ? value.slice(0, 10) : "—");
const plusDays = (value: string | null, days: number) => (value ? new Date(Date.parse(value) + days * 86_400_000).toISOString().slice(0, 10) : "—");

function CheckList({ title, checks }: { title: string; checks: ReviewCheck[] }) {
  return <div className="overflow-hidden rounded-[6px] border border-cloud">
    <h4 className="bg-glacier-mist px-4 py-2.5 text-sm font-semibold text-ink">{title}</h4>
    <ul>{checks.map((c) => <li key={c.key} className="grid grid-cols-[20px_150px_1fr] gap-2 border-t border-glacier-mist px-4 py-2 text-sm">
      <span aria-hidden="true" className={`text-center font-bold ${TONE[c.level].text}`}>{TONE[c.level].mark}</span>
      <span className="text-ink">{c.label}</span>
      <span className={c.level === "ok" ? "text-steel" : TONE[c.level].text}><span className="sr-only">{c.level === "ok" ? "Passed: " : c.level === "warn" ? "Check: " : "Problem: "}</span>{c.detail}</span>
    </li>)}</ul>
  </div>;
}

export function ShareholdersPanel() {
  const [status, setStatus] = useState<View>("pending");
  const [page, setPage] = useState(0);
  const [records, setRecords] = useState<Listed[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [selected, setSelected] = useState<Submission | null>(null);
  const [error, setError] = useState("");
  const [formOff, setFormOff] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [decision, setDecision] = useState<"approved" | "rejected" | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteText, setDeleteText] = useState("");
  const [registerChoice, setRegisterChoice] = useState("");
  const [registerQuery, setRegisterQuery] = useState("");
  const [registerHits, setRegisterHits] = useState<RegisterRow[] | null>(null);
  const [removeId, setRemoveId] = useState("");
  const [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch(`/api/admin/shareholders?status=${status}&page=${page}`, { cache: "no-store", signal: controller.signal });
        const data = await res.json();
        if (res.status === 503) { if (!controller.signal.aborted) setFormOff(true); return; }
        if (!res.ok) throw new Error(data.error ?? "Unable to load submissions.");
        if (!controller.signal.aborted) { setFormOff(false); setRecords(data.submissions); setCounts(data.counts ?? {}); }
      } catch (err) { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load submissions."); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    })();
    return () => controller.abort();
  }, [status, page, revision]);

  function closeDetails() { setSelected(null); setDecision(null); setDeleting(false); setDeleteText(""); setRegisterHits(null); setRegisterQuery(""); }

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) closeDetails(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, busy]);

  function reload(message: string) { closeDetails(); setRemoveId(""); setNotice(message); setLoading(true); setRevision((r) => r + 1); }
  function switchView(next: View) { setStatus(next); setPage(0); closeDetails(); setRemoveId(""); setLoading(true); setError(""); setNotice(""); }

  async function inspect(id: string) {
    setBusy(true); closeDetails(); setNotice(""); setError("");
    try {
      const res = await fetch(`/api/admin/shareholders/${id}`, { cache: "no-store" });
      const data = await res.json(); if (!res.ok) throw new Error(data.error ?? "Unable to load record.");
      setSelected(data.submission);
      setRegisterChoice(data.submission.registerCandidates?.find((r: RegisterRow) => r.linked_submission_id === data.submission.id)?.id ?? "");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to load record."); }
    finally { setBusy(false); }
  }
  async function send(id: string, method: "PATCH" | "DELETE", body: object | null, done: string, failed: string) {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const res = await fetch(`/api/admin/shareholders/${id}`, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      const data = await res.json(); if (!res.ok) throw new Error(data.error ?? failed);
      reload(done);
    } catch (err) { setError(err instanceof Error ? err.message : failed); }
    finally { setBusy(false); }
  }
  async function searchRegister() {
    const q = registerQuery.trim();
    if (q.length < 2) { setRegisterHits([]); setError("Type at least 2 letters of the name."); return; }
    setBusy(true); setError(""); setRegisterChoice("");
    try {
      const res = await fetch(`/api/admin/shareholders/register?q=${encodeURIComponent(q)}`, { cache: "no-store" });
      const data = await res.json(); if (!res.ok) throw new Error(data.error ?? "Register search failed.");
      setRegisterHits(data.entries);
    } catch (err) { setError(err instanceof Error ? err.message : "Register search failed."); }
    finally { setBusy(false); }
  }

  const archived = !!selected?.archived_at;
  const candidates = selected?.registerCandidates ?? [];
  const options = candidates.length ? candidates : registerHits ?? [];
  const chosen = options.find((r) => r.id === registerChoice) ?? null;
  const takenByOther = (r: RegisterRow) => !!r.linked_submission_id && r.linked_submission_id !== selected?.id;
  const checks: ReviewCheck[] = selected ? [...selected.review.checks] : [];
  if (selected && chosen) {
    const nameMatches = chosen.name.trim().toLowerCase() === selected.name.trim().toLowerCase();
    checks.push(nameMatches
      ? { key: "name", label: "Name", level: "ok", detail: "Same as the register" }
      : { key: "name", label: "Name", level: "warn", detail: `Form “${selected.name}”, register “${chosen.name}”. Confirm by phone.` });
  }
  const blocked = !!selected?.review.blocksApproval;
  const needsChoice = candidates.length > 0 && !registerChoice;
  const verdict = blocked
    ? { level: "fail" as const, text: "Duplicate DMAT: another approved record already has this DMAT, so this one can't be approved. Reject it, or archive the other record first." }
    : checks.some((c) => c.level !== "ok")
      ? { level: "warn" as const, text: "Something needs checking: call the shareholder before approving." }
      : needsChoice
        ? { level: "warn" as const, text: "Pick the matching register row to finish the checks." }
        : { level: "ok" as const, text: candidates.length || chosen ? "No conflicts found and a register row is picked: approve once the serial is confirmed." : "No conflicts found: approve, or call if anything looks off." };

  const columns: Record<View, string[]> = {
    pending: ["Name", "Address", "Phone", "Submitted"],
    approved: ["Name", "Address", "Phone", "Register serial", "Show in public search", "Approved on"],
    rejected: ["Name", "Address", "Phone", "Rejected on", "Auto-deletes on"],
    archived: ["Name", "Address", "Phone", "Was", "Archived on"],
  };
  const cells = (r: Listed): string[] => ({
    pending: [r.name, r.address, r.contact, day(r.created_at)],
    approved: [r.name, r.address, r.contact, r.register_serial ? `Serial ${r.register_serial}` : "—", r.public_consent ? "Yes" : "No", day(r.reviewed_at)],
    rejected: [r.name, r.address, r.contact, day(r.reviewed_at), plusDays(r.reviewed_at, 90)],
    archived: [r.name, r.address, r.contact, r.status, day(r.archived_at)],
  })[status];

  return <section className="space-y-8">
    <RegisterNamesPanel />
    <div className="space-y-5">
      <div>
        <h2 className="font-heading text-lg font-bold text-ink">Shareholder details submissions</h2>
        {!formOff && <p className="mt-2 max-w-3xl text-sm text-steel">Review each submission before approval. Approved shareholders appear in the sheet and the CSV download. ID numbers stay encrypted; open a record to see them.</p>}
      </div>
      {formOff ? <p className="rounded-[4px] border border-cloud bg-white p-5 text-sm text-steel">The shareholder details form is switched off, so there are no submissions to review.</p> : <>
        <div role="tablist" aria-label="Submission status" className="grid grid-cols-2 gap-1 border-b border-cloud sm:flex">
          {VIEWS.map((v) => <button key={v.value} role="tab" aria-selected={status === v.value} disabled={busy} onClick={() => switchView(v.value)}
            className={`-mb-px flex min-h-11 items-center justify-between gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-left text-sm sm:justify-start sm:px-4 ${status === v.value ? "border-brand-blue font-semibold text-brand-blue" : "border-transparent text-steel hover:text-brand-blue"}`}>
            {v.label}<span className="min-w-6 rounded-full bg-glacier-mist px-2 text-xs text-ink">{counts[v.value] ?? "–"}</span>
          </button>)}
        </div>
        {status === "approved" && <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-steel">The CSV has name, address, phone, register serial, publication choice and approval date. No ID numbers.</p>
          <a href="/api/admin/shareholders/export" download className={primaryClass}>Download CSV</a>
        </div>}
        {notice && <p role="status" className="text-sm text-brand-blue">{notice}</p>}
        {error && !selected && <p role="alert" className="text-sm text-[#B42318]">{error}</p>}
        {loading ? <p role="status" className="text-sm text-steel">Loading submissions…</p> : records.length === 0
          ? <p className="rounded-[6px] border border-cloud bg-white p-5 text-sm text-steel">No submissions in this view.</p>
          : <div className="overflow-x-auto rounded-[6px] border border-cloud bg-white">
            <table className="w-full min-w-[760px] border-collapse text-sm">
              <thead><tr>{["#", ...columns[status], ""].map((h, i) => <th key={i} scope="col" className="whitespace-nowrap border-b border-cloud bg-glacier-mist px-4 py-2.5 text-left text-xs font-semibold text-steel">{h}</th>)}</tr></thead>
              <tbody>{records.map((r, i) => <tr key={r.id} className="border-b border-glacier-mist last:border-0 hover:bg-glacier/60">
                <td className="px-4 py-3 align-top tabular-nums text-steel">{page * 20 + i + 1}</td>
                {cells(r).map((c, j) => <td key={j} className={`break-words px-4 py-3 align-top ${j === 0 ? "font-semibold text-brand-blue" : "tabular-nums text-ink"}`}>{c}</td>)}
                <td className="px-4 py-2 text-right align-top">
                  {removeId === r.id ? <div className="flex flex-wrap justify-end gap-2" role="group" aria-label={`Confirm removing ${r.name}`}>
                    <span className="self-center text-xs text-[#B42318]">Delete permanently?</span>
                    <button className={dangerClass} disabled={busy} onClick={() => void send(r.id, "DELETE", null, `${r.name}'s submission was removed.`, "Remove failed.")}>{busy ? "Removing…" : "Remove"}</button>
                    <button className={buttonClass} disabled={busy} onClick={() => setRemoveId("")}>Cancel</button>
                  </div> : <div className="flex flex-wrap justify-end gap-2">
                    <button className={status === "pending" ? primaryClass : buttonClass} disabled={busy} onClick={() => void inspect(r.id)}>{status === "pending" ? "Review" : "Open"}</button>
                    {status === "rejected" && <button className={dangerClass} disabled={busy} onClick={() => setRemoveId(r.id)}>Remove</button>}
                  </div>}
                </td>
              </tr>)}</tbody>
            </table>
          </div>}
        <div className="flex flex-wrap gap-3">
          <button className={buttonClass} disabled={page === 0 || busy || loading} onClick={() => { setPage((p) => p - 1); setLoading(true); closeDetails(); }}>Previous</button>
          <button className={buttonClass} disabled={records.length < 20 || busy || loading} onClick={() => { setPage((p) => p + 1); setLoading(true); closeDetails(); }}>Next</button>
          <button className={buttonClass} disabled={busy} onClick={() => { setLoading(true); setError(""); setRevision((r) => r + 1); }}>Refresh</button>
        </div>
        {status === "rejected" && records.length > 0 && <p className="text-xs text-steel">Rejected submissions delete themselves 90 days after rejection, or remove one now.</p>}
      </>}
    </div>

    {selected && <>
      <div className="fixed inset-0 z-40 bg-brand-blue-deep/40" aria-hidden="true" onClick={() => { if (!busy) closeDetails(); }} />
      <div role="dialog" aria-modal="true" aria-labelledby="review-name" className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[580px] flex-col bg-white shadow-[-20px_0_60px_rgba(8,46,80,0.18)]">
        <header className="flex items-start justify-between gap-4 border-b border-glacier-mist px-6 py-5">
          <div className="min-w-0"><p className="text-xs text-steel">{archived ? `Archived, was ${selected.status}` : selected.status === "pending" ? "Waiting for review" : selected.status === "approved" ? "Approved" : "Rejected"} · submitted {day(selected.created_at)}</p>
            <h3 id="review-name" className="break-words font-heading text-xl font-bold text-ink">{selected.name}</h3></div>
          <button className={buttonClass} disabled={busy} onClick={closeDetails}>Close</button>
        </header>
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <p className="rounded-r-[4px] border-l-[3px] border-status-fault bg-status-fault/10 px-3 py-2 text-sm text-[#8A1C12]">Private record — do not share or copy into public notices.</p>
          <dl className="grid grid-cols-[160px_1fr] gap-x-4 gap-y-2.5 text-sm">{Object.entries({ Address: selected.address, Phone: selected.contact, "Citizenship number": selected.details.citizenshipNumber, "National ID (NID)": selected.details.nidNumber, "DMAT / BOID": selected.details.dmatNumber, "Date of birth (AD)": selected.details.dob, "Shares (stated)": selected.details.shares ?? "Not given", "Show address & phone publicly": selected.public_consent ? "Yes" : "No" }).map(([label, value]) => <div key={label} className="contents"><dt className="text-steel">{label}</dt><dd className="break-words tabular-nums text-ink">{value}</dd></div>)}</dl>

          {!archived && selected.status !== "approved" && <fieldset className="rounded-[6px] border border-cloud p-4">
            <legend className="px-1 text-sm font-semibold text-ink">Company register match</legend>
            {candidates.length > 0 ? <p className="text-xs text-steel">Same name in the register: {candidates.length} row{candidates.length > 1 ? "s" : ""}. Names can repeat: confirm the serial against the company&apos;s register file before approving.</p>
              : <div className="rounded-[6px] border border-status-dev/40 bg-status-dev/10 p-3 text-sm text-ink">
                <p><strong>No register row has the name “{selected.name}”.</strong> It may be spelled differently (Geeta / Gita, a missing middle name). Search by first letters, or approve without a register row if this is a new shareholder.</p>
                <div className="mt-3 flex gap-2"><input aria-label="Search the register by name" value={registerQuery} onChange={(e) => setRegisterQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void searchRegister(); }} placeholder="e.g. Gita Sh" className="min-h-10 min-w-0 flex-1 rounded-[4px] border border-cloud bg-white px-3" />
                  <button className={buttonClass} disabled={busy} onClick={() => void searchRegister()}>Search register</button></div>
                {registerHits && registerHits.length === 0 && <p className="mt-2 text-xs text-steel">No register names start with that.</p>}
              </div>}
            {options.length > 0 && <div className="mt-3 space-y-2" role="radiogroup" aria-label="Register rows">{options.map((r) => {
              const taken = takenByOther(r);
              return <label key={r.id} className={`flex gap-3 rounded-[4px] border p-3 text-sm ${registerChoice === r.id ? "border-brand-blue bg-glacier" : "border-glacier-mist"} ${taken ? "opacity-60" : "cursor-pointer"}`}>
                <input type="radio" name="register-row" className="mt-1" value={r.id} checked={registerChoice === r.id} disabled={busy || taken} onChange={() => setRegisterChoice(r.id)} />
                <span><span className="block font-semibold text-ink">Serial {r.source_serial} · {r.name}</span>
                  {taken && <span className="mt-1 block text-xs text-steel">Already linked to another approved record</span>}</span>
              </label>;
            })}</div>}
          </fieldset>}

          {!archived && selected.status !== "approved" && <>
            <CheckList title={chosen ? `Checks for Serial ${chosen.source_serial}` : "Automatic checks on the form"} checks={checks} />
            <p role="status" className={`rounded-[6px] px-4 py-3 text-sm font-semibold ${TONE[verdict.level].bg} ${TONE[verdict.level].text}`}>{verdict.text}</p>
          </>}

          {decision && <div className="rounded-[6px] border border-cloud p-4" role="group" aria-label="Confirm review decision">
            <p className="text-sm text-ink">{decision === "approved"
              ? `${selected.name} will be ${chosen ? `matched to register serial ${chosen.source_serial} and ` : ""}added to the Approved sheet. ${selected.public_consent ? "Their address and phone will show in public search." : "Public search keeps showing their name only."}`
              : `${selected.name} moves to Rejected and is not shown in public search. It deletes itself 90 days after rejection.`}</p>
            <div className="mt-3 flex flex-wrap gap-3"><button className={decision === "approved" ? primaryClass : dangerClass} disabled={busy} onClick={() => void send(selected.id, "PATCH", { from: selected.status, status: decision, registerId: decision === "approved" && registerChoice ? registerChoice : null }, decision === "approved" ? "Approved and added to the sheet." : "Rejected.", "Review failed.")}>{busy ? "Saving…" : decision === "approved" ? "Approve" : "Reject"}</button>
              <button className={buttonClass} disabled={busy} onClick={() => setDecision(null)}>Cancel</button></div>
          </div>}

          {deleting && <div className="rounded-[6px] border border-status-fault/40 p-4" role="group" aria-label="Confirm permanent delete">
            <p className="text-sm text-ink">This permanently deletes this person&apos;s submitted details and cannot be undone. The company register name is not affected. Type <strong>{DELETE_WORD}</strong> to confirm.</p>
            <input aria-label={`Type ${DELETE_WORD} to confirm`} value={deleteText} onChange={(e) => setDeleteText(e.target.value)} className="mt-3 block min-h-10 w-full max-w-xs rounded-[4px] border border-cloud px-3" autoComplete="off" />
            <div className="mt-3 flex flex-wrap gap-3"><button className={dangerClass} disabled={busy || deleteText !== DELETE_WORD} onClick={() => void send(selected.id, "DELETE", null, "Record deleted permanently.", "Delete failed.")}>{busy ? "Deleting…" : "Delete permanently"}</button>
              <button className={buttonClass} disabled={busy} onClick={() => { setDeleting(false); setDeleteText(""); }}>Cancel</button></div>
          </div>}
          {error && <p role="alert" className="text-sm text-[#B42318]">{error}</p>}
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-glacier-mist px-6 py-4">
          {archived ? <>
            <button className={dangerClass} disabled={busy} onClick={() => { setDeleting(true); setDeleteText(""); }}>Delete permanently</button>
            <button className={buttonClass} disabled={busy} onClick={() => void send(selected.id, "PATCH", { action: "restore" }, "Record restored.", "Restore failed.")}>Restore</button>
          </> : <>
            <div className="flex flex-wrap gap-2">
              <button className={dangerClass} disabled={busy || selected.status === "rejected"} onClick={() => setDecision("rejected")}>{selected.status === "approved" ? "Reject / unpublish" : "Reject"}</button>
              <button className={buttonClass} disabled={busy} onClick={() => void send(selected.id, "PATCH", { action: "archive" }, "Record archived. It is hidden everywhere until restored.", "Archive failed.")}>Archive</button>
            </div>
            {selected.status !== "approved" && <button className={primaryClass} disabled={busy || blocked || needsChoice} onClick={() => setDecision("approved")}>Approve verified record</button>}
          </>}
        </footer>
      </div>
    </>}
  </section>;
}
