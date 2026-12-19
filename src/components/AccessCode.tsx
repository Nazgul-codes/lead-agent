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
      className="no-print flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        setAccessCode(code);
        setSaved(Boolean(code.trim()));
      }}
    >
      <label htmlFor="access-code" className="label">
        Access code
      </label>
      <input
        id="access-code"
        type="password"
        value={code}
        onChange={(e) => {
          setCode(e.target.value);
          setSaved(false);
        }}
        className="field !w-36 !py-1.5 font-mono text-sm"
      />
      <button type="submit" className="btn-ghost">
        {saved ? (
          <>
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Unlocked
          </>
        ) : (
          "Unlock"
        )}
      </button>
    </form>
  );
}
