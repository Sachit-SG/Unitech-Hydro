"use client";
import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";

type SearchResult = { name: string; address: string | null; contact: string | null };
const fields = [
  ["name", "Full name", "text", "name", 120, "As written on your citizenship certificate"],
  ["address", "Address", "text", "street-address", 300, ""],
  ["contact", "Contact number", "tel", "tel", 30, "Mobile number staff can call you on"],
  ["citizenshipNumber", "Citizenship number", "text", "off", 64, "As printed on the certificate, including any dashes"],
  ["nidNumber", "National ID (NID) number", "text", "off", 64, ""],
  ["dmatNumber", "DMAT / BOID (16 digits)", "text", "off", 16, "The 16-digit number from your broker or Meroshare"],
  ["dob", "Date of birth (AD)", "date", "bday", 10, "Your certificate shows the date in BS. Enter it in AD."],
  ["shares", "Number of shares (optional)", "number", "off", 10, ""],
] as const;
const inputClass = "mt-2 block w-full rounded-[4px] border border-cloud bg-white px-3 py-3 text-base text-brand-slate outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20 disabled:opacity-60";
const buttonClass = "rounded-[4px] bg-brand-blue px-5 py-3 text-sm font-semibold text-white hover:bg-brand-blue-deep disabled:cursor-wait disabled:opacity-60";

export function ShareholderForm({ enabled, directoryEnabled }: { enabled: boolean; directoryEnabled: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reference, setReference] = useState("");
  const requestId = useRef<string | null>(null);
  const submittedPayload = useRef("");
  const [query, setQuery] = useState("");
  const [searchedQuery, setSearchedQuery] = useState("");
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const payload = Object.fromEntries(fields.map(([key]) => [key, key === "shares" ? (data.get(key) === "" ? null : Number(data.get(key))) : data.get(key)]));
    const body = { ...payload, processingConsent: data.get("processingConsent") === "on", publicConsent: data.get("publicConsent") === "on" };
    const signature = JSON.stringify(body);
    // Same payload reuses its reference after a timeout; changed details get a new reference.
    if (!requestId.current || submittedPayload.current !== signature) requestId.current = crypto.randomUUID();
    submittedPayload.current = signature;
    setBusy(true); setError(""); setReference("");
    try {
      const res = await fetch("/api/shareholders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, requestId: requestId.current }) });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error ?? "Could not submit. Please try again.");
      setReference(result.reference); form.reset(); requestId.current = null; submittedPayload.current = "";
    } catch (err) { setError(err instanceof Error ? err.message : "Could not submit. Please try again."); }
    finally { setBusy(false); }
  }

  async function search(name: string, nextPage = 0) {
    if (searching) return;
    setSearching(true); setSearchError(""); setResults(null); setHasMore(false);
    try {
      const params = new URLSearchParams({ q: name.trim(), page: String(nextPage) });
      const res = await fetch(`/api/shareholders?${params}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Search unavailable.");
      setResults(data.results); setHasMore(data.hasMore); setPage(nextPage); setSearchedQuery(name.trim());
    } catch (err) { setSearchError(err instanceof Error ? err.message : "Search unavailable."); }
    finally { setSearching(false); }
  }

  if (!enabled && !directoryEnabled) return <section className="py-12"><h2 className="font-heading text-2xl text-brand-blue">Shareholder services will open soon</h2><p className="mt-4 max-w-2xl text-brand-slate">Please contact the company for shareholder enquiries while this service is being prepared.</p><Link href="/contact" className="mt-6 inline-block font-semibold text-brand-blue underline">Contact Unitech</Link></section>;

  return <div className="space-y-14 py-10 md:py-14">
    {directoryEnabled && <section aria-labelledby="directory-title" className="border-b border-cloud pb-10">
      <h2 id="directory-title" className="font-heading text-2xl font-bold text-brand-blue">Find a shareholder</h2>
      <p className="mt-3 max-w-2xl text-steel">Search by the beginning of a name. Company register names may appear with incomplete details. Address and phone appear only after staff verify a completed form and the shareholder permits publication.</p>
      <form onSubmit={(event) => { event.preventDefault(); void search(query); }} className="mt-6 flex max-w-2xl flex-col items-end gap-3 sm:flex-row" role="search">
        <label className="w-full text-sm font-medium text-brand-slate" htmlFor="shareholder-search">Shareholder name<input id="shareholder-search" className={inputClass} value={query} onChange={(e) => setQuery(e.target.value)} minLength={3} maxLength={100} required type="search" placeholder="Enter at least 3 characters" /></label>
        <button className={buttonClass} disabled={searching}>{searching ? "Searching…" : "Search"}</button>
      </form>
      {searchError && <p role="alert" className="mt-4 text-status-fault">{searchError}</p>}
      <div aria-live="polite" aria-busy={searching}>
        {results && <><p className="mt-6 text-sm text-steel">{results.length ? `Results for “${searchedQuery}”` : "No matching shareholder records found."}</p>
          {results.length > 0 && <div className="mt-4 overflow-x-auto rounded-[4px] border border-cloud"><table className="w-full text-left text-sm"><caption className="sr-only">Shareholder search results</caption><thead className="bg-mist text-brand-blue"><tr>{["Name", "Address", "Contact number"].map((s) => <th key={s} scope="col" className="px-4 py-3 font-semibold">{s}</th>)}</tr></thead><tbody>{results.map((r, i) => <tr key={`${r.name}-${i}`} className="border-t border-cloud bg-white"><td className="px-4 py-4">{r.name}</td><td className="px-4 py-4">{r.address ?? "Not provided"}</td><td className="whitespace-nowrap px-4 py-4">{r.contact ?? "Not provided"}</td></tr>)}</tbody></table></div>}
          <div className="mt-4 flex gap-4">{page > 0 && <button className="font-semibold text-brand-blue underline" disabled={searching} onClick={() => void search(searchedQuery, page - 1)}>Previous</button>}{hasMore && <button className="font-semibold text-brand-blue underline" disabled={searching} onClick={() => void search(searchedQuery, page + 1)}>Next</button>}</div></>}
      </div>
    </section>}
    {enabled ? <section aria-labelledby="submission-title" className="max-w-3xl">
      <p className="mb-4 text-sm text-steel">Found your name with missing details? Complete the form below for company review. A name match alone does not verify identity.</p>
      <h2 id="submission-title" className="font-heading text-2xl font-bold text-brand-blue">Submit your shareholder details</h2>
      <p className="mt-3 text-steel">Company staff check what you send against the share register. Sending this form doesn&rsquo;t change the register.</p>
      <p className="mt-5 border-l-4 border-brand-blue bg-mist p-4 text-sm leading-relaxed text-brand-slate">Your citizenship, NID, DMAT number and date of birth are only seen by authorised staff. Your address and phone number become public only if you tick the second box below.</p>
      <form onSubmit={(event) => void submit(event)} className="mt-7 space-y-6" aria-busy={busy}>
        <fieldset disabled={busy} className="grid gap-5 sm:grid-cols-2"><legend className="sr-only">Shareholder information</legend>{fields.map(([key, label, type, complete, max, hint]) => <label key={key} htmlFor={`shareholder-${key}`} className="flex flex-col text-sm font-medium text-brand-slate">{label}{hint && <span id={`shareholder-${key}-hint`} className="mt-1 block text-xs font-normal text-steel">{hint}</span>}<span aria-hidden="true" className="mt-auto" /><input id={`shareholder-${key}`} aria-describedby={hint ? `shareholder-${key}-hint` : undefined} name={key} type={type} autoComplete={complete} className={inputClass} required={key !== "shares"} maxLength={max} min={type === "number" ? 1 : type === "date" ? "1900-01-01" : undefined} max={type === "number" ? 2147483647 : type === "date" ? new Date().toISOString().slice(0, 10) : undefined} step={type === "number" ? 1 : undefined} pattern={key === "dmatNumber" ? "[0-9]{16}" : undefined} inputMode={key === "dmatNumber" || key === "nidNumber" ? "numeric" : undefined} /></label>)}</fieldset>
        <label className="flex items-start gap-3 text-sm leading-relaxed text-brand-slate"><input type="checkbox" name="processingConsent" required disabled={busy} className="mt-1 h-4 w-4 shrink-0" /><span>I confirm I am submitting my own information and consent to the company processing these details to review and maintain shareholder records, as described in the <Link href="/privacy" className="font-semibold text-brand-blue underline">privacy notice</Link>.</span></label>
        <label className="flex items-start gap-3 text-sm leading-relaxed text-brand-slate"><input type="checkbox" name="publicConsent" disabled={busy} className="mt-1 h-4 w-4 shrink-0" /><span>Show my address and phone number in the public search after approval. <span className="text-steel">(Optional. You can ask the company to remove them later.)</span></span></label>
        {error && <p role="alert" className="text-status-fault">{error}</p>}
        {reference && <div role="status" className="rounded-[4px] border border-cloud bg-mist p-4 text-brand-blue"><p className="font-semibold">Details received.</p><p className="mt-2 break-all text-sm">Your reference: {reference}</p><p className="mt-2 text-sm">Staff will check your details against the share register. If anything doesn&rsquo;t match, they&rsquo;ll contact you on the number you gave. Save this reference for any enquiry.</p></div>}
        <button className={buttonClass} disabled={busy}>{busy ? "Submitting…" : "Submit for review"}</button>
        <p className="text-sm text-steel">For corrections or removal requests, <Link href="/contact" className="text-brand-blue underline">contact the company</Link>. Do not send identity numbers through the general contact form.</p>
      </form>
    </section> : <section className="max-w-2xl"><h2 className="font-heading text-2xl font-bold text-brand-blue">Shareholder detail submissions will open soon</h2><p className="mt-3 text-steel">For corrections or missing information in the register, please contact the company. Do not send identity numbers through the general contact form.</p><Link href="/contact" className="mt-5 inline-block font-semibold text-brand-blue underline">Contact Unitech</Link></section>}
  </div>;
}
