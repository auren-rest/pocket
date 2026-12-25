"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

/** Sends a change to the API, shows its error message, and refreshes the page's figures. */
export function useSave() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save<T = unknown>(method: "POST" | "PUT" | "DELETE", path: string, body?: unknown): Promise<{ data?: T } | null> {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/${path}`, {
        method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body),
      });
      const json = res.status === 204 ? {} : await res.json();
      if (!res.ok) {
        const fields = json.error?.fields ? ` ${Object.values(json.error.fields).join(". ")}.` : "";
        setError((json.error?.message ?? "Could not save.") + fields);
        return null;
      }
      router.refresh();
      return json;
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { save, busy, error, setError };
}
