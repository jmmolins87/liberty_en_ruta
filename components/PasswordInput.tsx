"use client";

import { useState, type InputHTMLAttributes } from "react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { className?: string };

export default function PasswordInput({ className = "", disabled, ...props }: Props) {
  const [visible, setVisible] = useState(false);
  return (
    <span className="relative mt-2 block">
      <input {...props} disabled={disabled} type={visible ? "text" : "password"}
        className={`${className.replace(/\bmt-2\b/g, "").trim()} pr-12`} />
      <button tabIndex={0} type="button" disabled={disabled}
        aria-label={visible ? "Ocultar contraseña" : "Ver contraseña"}
        aria-pressed={visible}
        title={visible ? "Ocultar contraseña" : "Ver contraseña"}
        onClick={() => setVisible(!visible)}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-md text-on-surface-variant hover:text-primary disabled:opacity-50 cursor-pointer">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
          <circle cx="12" cy="12" r="3" />
          {visible && <path d="m4 4 16 16" />}
        </svg>
      </button>
    </span>
  );
}
