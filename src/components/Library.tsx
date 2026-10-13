"use client";

import { useCallback, useEffect, useState } from "react";
import type { LibraryEntry, LibrarySummary } from "@/lib/library";

// Binder colours, picked from the first tag so similar CVs share a colour.
const BINDER = ["#d9534f", "#4fb7b3", "#e8b04a", "#6b74e0", "#79c25a", "#ef7fae", "#f0a04b", "#8b93af"];
const colorFor = (s: LibrarySummary) => {
  const key = s.tags[0] ?? s.company ?? s.title;
  let h = 0;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return BINDER[h % BINDER.length];
};

const SHELF_SIZE = 8;

export function Library({
  onOpen,
  onUseForNewRole,
  refreshKey,
}: {
  onOpen: (e: LibraryEntry) => void;
  onUseForNewRole: (e: LibraryEntry) => void;
  refreshKey: number;
}) {
  const [items, setItems] = useState<LibrarySummary[]>([]);
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<LibraryEntry | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (query: string) => {
    const r = await fetch(`/api/library?q=${encodeURIComponent(query)}`).then((r) => r.json());
    setItems(r.items);
    setLoading(false);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => load(q), 150);
    return () => clearTimeout(t);
  }, [q, load, refreshKey]);

  const pick = async (id: string) => setPicked(await fetch(`/api/library/${id}`).then((r) => r.json()));

  const shelves: LibrarySummary[][] = [];
  for (let i = 0; i < Math.max(items.length, 1); i += SHELF_SIZE) shelves.push(items.slice(i, i + SHELF_SIZE));
  while (shelves.length < 3) shelves.push([]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-dialog text-xl">The Archive: every CV you&apos;ve made</h2>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search company, role, tag, note…"
          className="w-64 rounded border-2 border-[#1d1a2f] bg-white px-2 py-1.5 text-sm text-[#1d1a2f]"
        />
      </div>

      {/* The warehouse */}
      <div className="warehouse">
        <div className="warehouse-sign font-pixel">ARCHIVE</div>
        {shelves.map((shelf, si) => (
          <div key={si} className="shelf">
            <div className="shelf-row">
              {shelf.map((it) => (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => pick(it.id)}
                  className={`binder ${picked?.id === it.id ? "binder-out" : ""}`}
                  style={{ "--binder": colorFor(it) } as React.CSSProperties}
                  title={`${it.title}${it.tags.length ? ` · #${it.tags.join(" #")}` : ""}`}
                >
                  {it.isMaster && <span className="binder-star">★</span>}
                  <span className="binder-label">{it.company || it.title}</span>
                  <span className="binder-sub">{it.role}</span>
                  {it.scoreAfter != null && <span className="binder-score">{Math.round(it.scoreAfter)}</span>}
                </button>
              ))}
              {shelf.length === 0 && si === 0 && !loading && (
                <p className="font-dialog self-center px-3 text-base text-[#f6edcf]">
                  Empty shelves. Run the crew, then press SAVE TO ARCHIVE, or save your CV from the Brief tab.
                </p>
              )}
            </div>
            <div className="shelf-board" />
          </div>
        ))}
      </div>

      {picked && (
        <BinderDetail
          key={picked.id + picked.updatedAt}
          entry={picked}
          onClose={() => setPicked(null)}
          onChanged={(e) => {
            setPicked(e);
            load(q);
          }}
          onDeleted={() => {
            setPicked(null);
            load(q);
          }}
          onOpen={onOpen}
          onUseForNewRole={onUseForNewRole}
        />
      )}
    </div>
  );
}

function BinderDetail({
  entry,
  onClose,
  onChanged,
  onDeleted,
  onOpen,
  onUseForNewRole,
}: {
  entry: LibraryEntry;
  onClose: () => void;
  onChanged: (e: LibraryEntry) => void;
  onDeleted: () => void;
  onOpen: (e: LibraryEntry) => void;
  onUseForNewRole: (e: LibraryEntry) => void;
}) {
  const [title, setTitle] = useState(entry.title);
  const [notes, setNotes] = useState(entry.notes);
  const [tags, setTags] = useState(entry.tags);
  const [tagInput, setTagInput] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const dirty = title !== entry.title || notes !== entry.notes || tags.join("|") !== entry.tags.join("|");

  const patch = async (body: object) => {
    const r = await fetch(`/api/library/${entry.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).then((r) => r.json());
    onChanged(r);
  };
  const addTag = () => {
    const t = tagInput.trim().toLowerCase().replace(/^#/, "");
    if (t && !tags.includes(t)) setTags([...tags, t]);
    setTagInput("");
  };
  const btn = "px-btn !text-[0.55rem] !px-2.5 !py-2";

  return (
    <div className="rounded-md border-[3px] border-[#1d1a2f] bg-[#fffdf5] p-4 shadow-[0_4px_0_#1d1a2f]">
      <div className="flex items-start justify-between gap-3">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="font-dialog w-full bg-transparent text-2xl outline-none focus:underline"
          aria-label="Title"
        />
        <button type="button" onClick={onClose} className="font-pixel text-xs" aria-label="Put back on the shelf">
          ✕
        </button>
      </div>
      <p className="text-sm text-muted">
        {[entry.role, entry.company].filter(Boolean).join(" @ ") || "No role yet"} · updated {new Date(entry.updatedAt).toLocaleDateString()}
        {entry.scoreAfter != null && (
          <>
            {" "}
            · ATS {Math.round(entry.scoreBefore ?? 0)} → <strong>{Math.round(entry.scoreAfter)}</strong>
          </>
        )}
        {entry.isMaster && <span className="ml-2 font-semibold text-[#b7791f]">★ Master CV</span>}
      </p>

      <div className="mt-3">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Tags</p>
        <div className="flex flex-wrap items-center gap-1.5">
          {tags.map((t) => (
            <span key={t} className="inline-flex items-center gap-1 rounded-full border-2 border-[#1d1a2f] bg-[#c7e9ff] px-2 py-0.5 text-xs">
              #{t}
              <button type="button" onClick={() => setTags(tags.filter((x) => x !== t))} aria-label={`Remove ${t}`}>
                ×
              </button>
            </span>
          ))}
          <input
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                addTag();
              }
            }}
            onBlur={addTag}
            placeholder="+ tag (Enter)"
            className="w-28 rounded border border-line bg-white px-2 py-0.5 text-xs"
          />
        </div>
      </div>

      <label className="mt-3 block">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted">Notes</span>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="e.g. Used for the Senior DE role at Acme, applied 12 Oct, recruiter call on Friday"
          className="mt-1 h-20 w-full rounded border-2 border-[#1d1a2f] bg-white px-2 py-1.5 text-sm"
        />
      </label>

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={!dirty} onClick={() => patch({ title, notes, tags })} className={`${btn} bg-[#e8b04a] text-[#1d1a2f]`}>
          SAVE
        </button>
        {entry.report && (
          <button type="button" onClick={() => onOpen(entry)} className={`${btn} bg-white`}>
            OPEN
          </button>
        )}
        <button type="button" onClick={() => onUseForNewRole(entry)} className={`${btn} bg-[#c7e9ff]`}>
          USE FOR A NEW ROLE
        </button>
        <button
          type="button"
          onClick={async () => onChanged(await fetch(`/api/library/${entry.id}`, { method: "POST" }).then((r) => r.json()))}
          className={`${btn} bg-white`}
        >
          DUPLICATE
        </button>
        {!entry.isMaster && (
          <button type="button" onClick={() => patch({ isMaster: true })} className={`${btn} bg-white`}>
            ★ SET AS MASTER
          </button>
        )}
        {confirmDelete ? (
          <span className="flex items-center gap-2 text-sm">
            Shred this binder?
            <button
              type="button"
              onClick={async () => {
                await fetch(`/api/library/${entry.id}`, { method: "DELETE" });
                onDeleted();
              }}
              className={`${btn} bg-[#ffe1dc] text-bad`}
            >
              YES, DELETE
            </button>
            <button type="button" onClick={() => setConfirmDelete(false)} className={`${btn} bg-white`}>
              KEEP
            </button>
          </span>
        ) : (
          <button type="button" onClick={() => setConfirmDelete(true)} className={`${btn} bg-white text-bad`}>
            DELETE
          </button>
        )}
      </div>
    </div>
  );
}
