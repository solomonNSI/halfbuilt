"use client";

import { useEffect, useRef } from "react";

type GraphToggleProps = {
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
};

export function GraphToggle({ checked, disabled, onChange }: GraphToggleProps) {
  const ref = useRef<SakugaToggleElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || el.checked === checked) return;
    el.checked = checked;
  }, [checked]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onFlip = () => {
      onChange(el.checked);
    };
    el.addEventListener("change", onFlip);
    return () => el.removeEventListener("change", onFlip);
  }, [onChange]);

  return (
    <label className="flex w-full cursor-pointer items-center gap-2 text-sm font-semibold text-muted sm:w-auto">
      <sakuga-toggle ref={ref} label="On graph" checked={checked} disabled={disabled} />
      <span className="text-muted">On graph</span>
    </label>
  );
}