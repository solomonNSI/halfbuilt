"use client";

import { useState } from "react";

type UnpushedFormProps = {
  onSubmit: (title: string, description: string) => Promise<void>;
};

export function UnpushedForm({ onSubmit }: UnpushedFormProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await onSubmit(title.trim(), description.trim());
      setTitle("");
      setDescription("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add project");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-xl border border-dashed border-line bg-panel/50 p-4">
      <p className="text-sm font-medium text-fg">Add an unpushed project</p>
      <p className="mt-1 text-xs text-muted">No repo required — just title and one sentence.</p>
      <input
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Project title"
        maxLength={80}
        required
        className="mt-3 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg placeholder:text-muted focus:border-accent focus:outline-none"
      />
      <input
        type="text"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="One sentence about what it does"
        maxLength={280}
        required
        className="mt-2 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg placeholder:text-muted focus:border-accent focus:outline-none"
      />
      {error ? <p className="mt-2 text-sm text-reviving">{error}</p> : null}
      <button
        type="submit"
        disabled={busy || !title.trim() || !description.trim()}
        className="mt-3 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-bg disabled:opacity-40"
      >
        {busy ? "Adding…" : "Add project"}
      </button>
    </form>
  );
}