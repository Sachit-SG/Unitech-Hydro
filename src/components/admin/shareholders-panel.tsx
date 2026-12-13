"use client";
import { useEffect, useState } from "react";
import { RegisterNamesPanel } from "@/components/admin/register-names-panel";

type RegisterCandidate = { id: string; source_serial: number; name: string; linked_submission_id: string | null };
type Submission = { registerCandidates?: RegisterCandidate[]; id: string; name: string; address: string; contact: string; public_consent: boolean; status: string; created_at: string; archived_at?: string | null; details?: { citizenshipNumber: string; nidNumber: string; dmatNumber: string; dob: string; shares: number | null } };
const buttonClass = "min-h-11 rounded-[4px] border border-cloud px-4 text-sm font-semibold text-brand-blue hover:bg-glacier-mist disabled:opacity-50";
const dangerClass = "min-h-11 rounded-[4px] border border-status-fault/50 px-4 text-sm font-semibold text-status-fault hover:bg-status-fault/10 disabled:opacity-50";
const VIEWS = [
  { value: "pending", label: "Waiting for review" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "archived", label: "Archived" },
];
const DELETE_WORD = "DELETE";

export function ShareholdersPanel() {
  const [status, setStatus] = useState("pending");
  const [page, setPage] = useState(0);
  const [records, setRecords] = useState<Submission[]>([]);
  const [selected, setSelected] = useState<Submission | null>(null);
  const [error, setError] = useState("");
  const [formOff, setFormOff] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [decision, setDecision] = useState<"approved" | "rejected" | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteText, setDeleteText] = useState("");
  const [registerChoice, setRegisterChoice] = useState("");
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
        if (!controller.signal.aborted) { setFormOff(false); setRecords(data.submissions); }
      } catch (err) { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load submissions."); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    })();
    return () => controller.abort();
  }, [status, page, revision]);

  function closeDetails() { setSelected(null); setDecision(null); setDeleting(false); setDeleteText(""); }
  function reload(message: string) { closeDetails(); setNotice(message); setLoading(true); setRevision((r) => r + 1); }

  async function inspect(id: string) {
    setBusy(true); closeDetails(); setNotice(""); setError("");
    try {
      const res = await fetch(`/api/admin/shareholders/${id}`, { cache: "no-store" });
      const data = await res.json(); if (!res.ok) throw new Error(data.error ?? "Unable to load record.");
      setSelected(data.submission); setRegisterChoice(data.submission.registerCandidates?.find((r: RegisterCandidate) => r.linked_submission_id === data.submission.id)?.id ?? "");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to load record."); }
    finally { setBusy(false); }
  }
  async function send(method: "PATCH" | "DELETE", body: object | null, done: string, failed: string) {
    if (!selected || busy) return;
    setBusy(true); setError("");
    try {
      const res = await fetch(`/api/admin/shareholders/${selected.id}`, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      const data = await res.json(); if (!res.ok) throw new Error(data.error ?? failed);
      reload(done);
    } catch (err) { setError(err instanceof Error ? err.message : failed); }
    finally { setBusy(false); }
  }
  const review = (next: "approved" | "rejected") => send("PATCH", { from: selected?.status, status: next, registerId: next === "approved" && registerChoice ? registerChoice : null }, "Review decision saved.", "Review failed.");
  const archived = !!selected?.archived_at;

  return <section className="space-y-6">
    <RegisterNamesPanel />
    <div className="space-y-5">
      <h2 className="font-heading text-lg font-bold text-ink">Shareholder details submissions</h2>
      {formOff ? <p className="rounded-[4px] border border-cloud bg-white p-5 text-sm text-steel">The shareholder details form is switched off, so there are no submissions to review.</p> : <>
        <p className="max-w-3xl text-sm text-steel">Verify the identity and shareholding against the company register before approval. Approval publishes only name, address and phone when the shareholder opted in. Archive hides a record everywhere and can be undone; only archived records can be deleted permanently.</p>
        <label className="block text-sm font-medium">Show<select className="ml-3 min-h-11 rounded border border-cloud bg-white px-2" value={status} disabled={busy} onChange={(e) => { setStatus(e.target.value); setPage(0); closeDetails(); setLoading(true); setError(""); }}>{VIEWS.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}</select></label>
        {notice && <p role="status" className="text-brand-blue">{notice}</p>}
        {error && <p role="alert" className="text-status-fault">{error}</p>}
        {loading ? <p role="status">Loading submissions…</p> : <ul className="divide-y divide-cloud rounded-[4px] border border-cloud bg-white">{records.length === 0 && <li className="p-5 text-steel">No submissions in this view.</li>}{records.map((r) => <li key={r.id} className="flex flex-wrap items-center justify-between gap-4 p-5"><div className="min-w-0 flex-1"><p className="break-words font-semibold text-brand-blue">{r.name}</p><p className="mt-1 break-words text-sm text-steel">{r.address} · {r.contact}</p><p className="mt-1 text-xs text-steel">Public contact consent: {r.public_consent ? "Yes" : "No"}{r.archived_at ? ` · Archived (was ${r.status})` : ""}</p></div><button className={buttonClass} disabled={busy} onClick={() => void inspect(r.id)}>Open</button></li>)}</ul>}
        <div className="flex flex-wrap gap-3"><button className={buttonClass} disabled={page === 0 || busy || loading} onClick={() => { setPage((p) => p - 1); setLoading(true); closeDetails(); }}>Previous</button><button className={buttonClass} disabled={records.length < 20 || busy || loading} onClick={() => { setPage((p) => p + 1); setLoading(true); closeDetails(); }}>Next</button><button className={buttonClass} disabled={busy} onClick={() => { setLoading(true); setError(""); setRevision((r) => r + 1); }}>Refresh</button></div>
      </>}
      {selected && <div className="rounded-[4px] border border-cloud bg-white p-5" aria-labelledby="review-name">
        <h3 id="review-name" className="break-words font-heading text-xl text-brand-blue">{selected.name}</h3>
        <p className="mt-2 text-sm text-steel">Private record — do not share or copy into public notices.</p>
        <dl className="mt-5 grid gap-4 sm:grid-cols-2">{Object.entries({ Address: selected.address, Contact: selected.contact, Citizenship: selected.details?.citizenshipNumber, NID: selected.details?.nidNumber, DMAT: selected.details?.dmatNumber, "DOB (AD)": selected.details?.dob, Shares: selected.details?.shares ?? "Not provided", "Public consent": selected.public_consent ? "Yes" : "No", Status: archived ? `Archived (was ${selected.status})` : selected.status }).map(([label, value]) => <div key={label}><dt className="text-xs text-steel">{label}</dt><dd className="mt-1 break-words font-medium">{value}</dd></div>)}</dl>
        {!archived && selected.registerCandidates && selected.registerCandidates.length > 0 && <label className="mt-5 block text-sm font-medium">Verified company register match<select value={registerChoice} disabled={busy} onChange={(e) => setRegisterChoice(e.target.value)} className="mt-2 block min-h-11 w-full rounded border border-cloud bg-white px-3"><option value="">Choose only after verifying identity</option>{selected.registerCandidates.map((r) => <option key={r.id} value={r.id}>Register serial {r.source_serial}: {r.name}</option>)}</select><span className="mt-2 block text-xs text-steel">Names can repeat. Confirm the source serial using company records; the form alone is not proof.</span></label>}
        <div className="mt-6 flex flex-wrap gap-3">
          {!archived && <>
            <button className={buttonClass} disabled={busy || selected.status === "approved" || (!!selected.registerCandidates?.length && !registerChoice)} onClick={() => setDecision("approved")}>Approve verified record</button>
            <button className={buttonClass} disabled={busy || selected.status === "rejected"} onClick={() => setDecision("rejected")}>Reject / unpublish</button>
            <button className={buttonClass} disabled={busy} onClick={() => void send("PATCH", { action: "archive" }, "Record archived. It is hidden everywhere until restored.", "Archive failed.")}>Archive</button>
          </>}
          {archived && <>
            <button className={buttonClass} disabled={busy} onClick={() => void send("PATCH", { action: "restore" }, "Record restored.", "Restore failed.")}>Restore</button>
            <button className={dangerClass} disabled={busy} onClick={() => { setDeleting(true); setDeleteText(""); }}>Delete permanently</button>
          </>}
          <button className={buttonClass} disabled={busy} onClick={closeDetails}>Close</button>
        </div>
        {decision && <div className="mt-5 border-t border-cloud pt-4" role="group" aria-label="Confirm review decision"><p className="text-sm">{decision === "approved" ? "Confirm that you verified the identity and shareholding against the official company register. Only consented contact details will become public." : "Confirm rejection. This record will not appear in public search, and it is deleted automatically 90 days after rejection."}</p><div className="mt-3 flex flex-wrap gap-3"><button className={buttonClass} disabled={busy} onClick={() => void review(decision)}>{busy ? "Saving…" : "Confirm decision"}</button><button className={buttonClass} disabled={busy} onClick={() => setDecision(null)}>Cancel</button></div></div>}
        {deleting && <div className="mt-5 border-t border-cloud pt-4" role="group" aria-label="Confirm permanent delete">
          <p className="text-sm">This permanently deletes this person&apos;s submitted details and cannot be undone. The company register name is not affected. Type <strong>{DELETE_WORD}</strong> to confirm.</p>
          <input aria-label={`Type ${DELETE_WORD} to confirm`} value={deleteText} onChange={(e) => setDeleteText(e.target.value)} className="mt-3 block min-h-11 w-full max-w-xs rounded border border-cloud px-3" autoComplete="off" />
          <div className="mt-3 flex flex-wrap gap-3"><button className={dangerClass} disabled={busy || deleteText !== DELETE_WORD} onClick={() => void send("DELETE", null, "Record deleted permanently.", "Delete failed.")}>{busy ? "Deleting…" : "Delete permanently"}</button><button className={buttonClass} disabled={busy} onClick={() => { setDeleting(false); setDeleteText(""); }}>Cancel</button></div>
        </div>}
      </div>}
    </div>
  </section>;
}
