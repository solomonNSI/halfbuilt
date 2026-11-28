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
    <form
      onSubmit={handleSubmit}
      className="sk-card border-dashed bg-panel/80 p-5 shadow-[var(--shadow-sk-sm)]"
    >
      <p className="sk-display text-lg">Add an unpushed project</p>
      <p className="mt-1 text-xs font-medium italic text-muted">No repo required — just title and one sentence.</p>
      <input
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Project title"
        maxLength={80}
        required
        className="sk-input mt-4"
      />
      <input
        type="text"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="One sentence about what it does"
        maxLength={280}
        required
        className="sk-input mt-2"
      />
      {error ? <p className="mt-2 text-sm font-medium text-reviving">{error}</p> : null}
      <div className="mt-4">
        <sakuga-button type="submit" disabled={busy || !title.trim() || !description.trim()}>
          {busy ? "Adding…" : "Add project"}
        </sakuga-button>
      </div>
    </form>
  );
}