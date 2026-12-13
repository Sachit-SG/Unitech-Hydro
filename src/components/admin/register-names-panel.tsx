"use client";
import { useState } from "react";

type Entry = { id: string; source_serial: number; name: string; public_name: boolean };
const buttonClass =
  "min-h-11 rounded-[4px] border border-cloud px-4 text-sm font-semibold text-brand-blue hover:bg-glacier-mist disabled:opacity-50";

/** Hide or show company register names in public search. Reversible, so no confirm step. */
export function RegisterNamesPanel() {
  const [query, setQuery] = useState("");
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSearching(true);
    try {
      const res = await fetch(`/api/admin/shareholders/register?q=${encodeURIComponent(query)}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Search failed.");
      setEntries(data.entries);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed.");
    } finally {
      setSearching(false);
    }
  }

  async function setVisible(entry: Entry, visible: boolean) {
    setError("");
    setBusyId(entry.id);
    try {
      const res = await fetch(`/api/admin/shareholders/register/${entry.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visible }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Update failed.");
      setEntries((prev) => prev?.map((x) => (x.id === entry.id ? data.entry : x)) ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section aria-labelledby="register-names" className="rounded-[4px] border border-cloud bg-white p-5">
      <h2 id="register-names" className="font-heading text-lg font-bold text-ink">Register names in public search</h2>
      <p className="mt-2 max-w-3xl text-sm text-steel">
        If someone asks for their name to be removed from the website search, find it here and choose
        &ldquo;Hide from search&rdquo;. You can show it again at any time. The official share register is not changed.
      </p>
      <form onSubmit={(e) => void search(e)} className="mt-4 flex flex-col gap-3 sm:flex-row">
        <label className="sr-only" htmlFor="register-query">Name</label>
        <input
          id="register-query"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="First letters of the name"
          className="min-h-11 flex-1 rounded-[4px] border border-cloud px-3"
        />
        <button type="submit" className={buttonClass} disabled={searching || query.trim().length < 2}>
          {searching ? "Searching…" : "Find name"}
        </button>
      </form>
      {error && <p role="alert" className="mt-3 text-sm text-status-fault">{error}</p>}
      {entries && (
        <ul className="mt-4 divide-y divide-cloud rounded-[4px] border border-cloud">
          {entries.length === 0 && <li className="p-4 text-sm text-steel">No register names start with that.</li>}
          {entries.map((entry) => (
            <li key={entry.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="break-words font-semibold text-brand-blue">{entry.name}</p>
                <p className="mt-1 text-xs text-steel">
                  Register serial {entry.source_serial} ·{" "}
                  <span className={entry.public_name ? "text-brand-teal" : "text-status-fault"}>
                    {entry.public_name ? "Shown in search" : "Hidden from search"}
                  </span>
                </p>
              </div>
              <button
                type="button"
                className={buttonClass}
                disabled={busyId === entry.id}
                onClick={() => void setVisible(entry, !entry.public_name)}
              >
                {busyId === entry.id ? "Saving…" : entry.public_name ? "Hide from search" : "Show in search"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
