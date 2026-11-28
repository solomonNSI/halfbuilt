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
    <form onSubmit={handleSubmit} className="sk-terminal w-full max-w-full">
      <div className="panel-head">
        <span className="panel-head-title">
          <span className="panel-head-dot" aria-hidden />
          unpushed.txt
        </span>
        <span className="panel-head-tag">OPTIONAL</span>
      </div>
      <div className="panel-inner">
        <p className="sk-display text-base">Add an unpushed project</p>
        <p className="mt-1 text-xs text-muted">No repo required — just title and one sentence.</p>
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
        {error ? <p className="sk-error mt-2">{error}</p> : null}
        <div className="mt-4">
          <sakuga-button type="submit" disabled={busy || !title.trim() || !description.trim()}>
            {busy ? "Adding…" : "Add project"}
          </sakuga-button>
        </div>
      </div>
    </form>
  );
}