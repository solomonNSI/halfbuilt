"use client";

import { forwardRef, useImperativeHandle, useRef } from "react";

export type SakugaToastHostHandle = {
  show: (message: string) => void;
  hide: () => void;
};

export const SakugaToastHost = forwardRef<SakugaToastHostHandle>(function SakugaToastHost(_, ref) {
  const elRef = useRef<SakugaToastElement | null>(null);

  useImperativeHandle(ref, () => ({
    show(message: string) {
      elRef.current?.show?.(message);
    },
    hide() {
      elRef.current?.hide?.();
    },
  }));

  return (
    <sakuga-toast
      ref={elRef}
      duration={3.2}
      style={{
        position: "fixed",
        left: "50%",
        bottom: "28px",
        transform: "translateX(-50%)",
        zIndex: 60,
      }}
    />
  );
});