"use client";

import { useEffect, useRef, useState } from "react";

export type ToastTone = "success" | "danger" | "warning";

type ToastItem = { id: number; tone: ToastTone; message: string };

const eventName = "liberty-toast";

/** Fire-and-forget toast: success (done), warning (caution/partial) or danger (failed). */
export function showToast(tone: ToastTone, message: string) {
  window.dispatchEvent(new CustomEvent(eventName, { detail: { tone, message } }));
}

const styles: Record<ToastTone, string> = {
  success: "bg-secondary-container text-on-secondary-container border-secondary",
  warning: "bg-tertiary-container text-on-tertiary-container border-tertiary",
  danger: "bg-error-container text-on-error-container border-error",
};

const labels: Record<ToastTone, string> = {
  success: "Correcto",
  warning: "Aviso",
  danger: "Error",
};

export function ToastViewport() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  useEffect(() => {
    const onToast = (event: Event) => {
      const { tone, message } = (event as CustomEvent<{ tone: ToastTone; message: string }>).detail;
      setToasts(current => {
        // The same message twice in a row (e.g. re-check on every private
        // route) is one toast, not a stack.
        if (current.some(toast => toast.tone === tone && toast.message === message)) return current;
        const id = nextId.current++;
        window.setTimeout(() => setToasts(items => items.filter(toast => toast.id !== id)), 7000);
        return [...current.slice(-3), { id, tone, message }];
      });
    };
    window.addEventListener(eventName, onToast);
    return () => window.removeEventListener(eventName, onToast);
  }, []);

  if (!toasts.length) return null;
  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-4 z-[100] grid gap-2 sm:left-auto sm:max-w-md">
      {toasts.map(toast => (
        <div key={toast.id} data-toast={toast.tone}
          role={toast.tone === "danger" ? "alert" : "status"}
          className={`flex items-start gap-3 rounded-lg border px-4 py-3 shadow-lg ${styles[toast.tone]}`}>
          <p className="text-body-md">
            <strong className="sr-only">{labels[toast.tone]}: </strong>
            {toast.message}
          </p>
          <button type="button" aria-label="Cerrar aviso"
            className="pointer-events-auto ml-auto min-h-8 min-w-8 shrink-0 rounded-full text-label-lg"
            onClick={() => setToasts(items => items.filter(item => item.id !== toast.id))}>
            ×
          </button>
        </div>
      ))}
    </div>
  );
}

/** Shows a toast once on mount, for server-rendered confirmations (redirects). */
export function ToastOnMount({ tone, message }: { tone: ToastTone; message: string }) {
  const shown = useRef(false);
  useEffect(() => {
    if (shown.current) return;
    shown.current = true;
    showToast(tone, message);
  }, [tone, message]);
  return null;
}
