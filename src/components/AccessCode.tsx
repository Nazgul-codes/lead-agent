"use client";

import { useEffect, useState } from "react";
import { getAccessCode, setAccessCode } from "@/lib/apiClient";

/** Shown only on deployments that set NEXT_PUBLIC_REQUIRE_ACCESS_CODE=1. */
export function AccessCode() {
  const [code, setCode] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const existing = getAccessCode();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading localStorage after mount
    setCode(existing);
    setSaved(Boolean(existing));
  }, []);

  if (process.env.NEXT_PUBLIC_REQUIRE_ACCESS_CODE !== "1") return null;

  return (
    <form
      className="no-print flex items-center gap-2 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        setAccessCode(code);
        setSaved(Boolean(code.trim()));
      }}
    >
      <label htmlFor="access-code" className="text-slate-600">
        Demo access code
      </label>
      <input
        id="access-code"
        type="password"
        value={code}
        onChange={(e) => {
          setCode(e.target.value);
          setSaved(false);
        }}
        className="w-32 rounded-md border border-slate-300 px-2 py-1"
      />
      <button type="submit" className="rounded-md bg-slate-800 px-3 py-1 text-white hover:bg-slate-700">
        {saved ? "Saved" : "Save"}
      </button>
    </form>
  );
}
