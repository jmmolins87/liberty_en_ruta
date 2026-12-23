"use client";

import { useState, type InputHTMLAttributes } from "react";

export default function PasswordField({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  const [visible, setVisible] = useState(false);
  return (
    <span className="relative mt-2 block">
      <input {...props} type={visible ? "text" : "password"} className={className.replace("mt-2 ", "") + " pr-12"} />
      <button tabIndex={0} type="button" aria-label={visible ? "Ocultar contraseña" : "Ver contraseña"} aria-pressed={visible}
        onClick={() => setVisible(!visible)}
        className="absolute right-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full text-on-surface-variant hover:text-primary">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />
          {visible && <path d="m4 4 16 16" />}
        </svg>
      </button>
    </span>
  );
}
