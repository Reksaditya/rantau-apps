import type { SupabaseClient, User } from "@supabase/supabase-js";

type AppSession =
  | { status: "active"; data: { user: User }; remainingMs: number; error: null }
  | {
    status: "missing" | "expired" | "unavailable";
    data: { user: null };
    remainingMs: null;
    error: Error;
  };

export async function getAppSession(supabase: SupabaseClient): Promise<AppSession> {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) {
    return {
      status: "missing", data: { user: null }, remainingMs: null,
      error: error ?? new Error("Silakan masuk kembali."),
    };
  }

  const { data, error: expiryError } = await supabase.rpc("get_app_session_expiry");
  if (!expiryError && data === null) {
    return {
      status: "expired", data: { user: null }, remainingMs: null,
      error: new Error("Sesi 5 jam Anda telah berakhir."),
    };
  }

  const remainingMs = typeof data === "string" ? Date.parse(data) - Date.now() : NaN;
  if (expiryError || !Number.isFinite(remainingMs)) {
    return {
      status: "unavailable", data: { user: null }, remainingMs: null,
      error: new Error("Status sesi tidak dapat diperiksa."),
    };
  }

  if (remainingMs <= 0) {
    return {
      status: "expired", data: { user: null }, remainingMs: null,
      error: new Error("Sesi 5 jam Anda telah berakhir."),
    };
  }

  return { status: "active", data: { user }, remainingMs, error: null };
}
