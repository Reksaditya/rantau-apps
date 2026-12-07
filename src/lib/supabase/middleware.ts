import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicEnv } from "@/lib/env";
import { getAppSession } from "./app-session";

const PROTECTED_PATH_PREFIXES = [
  "/dashboard",
  "/onboarding",
  "/roadmaps",
  "/assistant",
  "/forum",
  "/mentors",
  "/consultations",
  "/settings",
];

const AUTH_PATHS = ["/login", "/register"];

export async function updateSupabaseSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  let supabaseResponse = NextResponse.next({
    request,
  });

  const { supabaseUrl, supabaseAnonKey, isSupabaseConfigured } = getPublicEnv();
  // Route handlers check the same session policy and refresh their own cookies.
  if (!isSupabaseConfigured || pathname.startsWith("/api/")) {
    return supabaseResponse;
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const { status, data: { user } } = await getAppSession(supabase);
  if (status === "expired") {
    await supabase.auth.signOut({ scope: "local" });
  }

  const isProtectedRoute = PROTECTED_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  const isAuthRoute = AUTH_PATHS.some(
    (authPath) => pathname === authPath || pathname.startsWith(`${authPath}/`)
  );

  if (isProtectedRoute && !user) {
    if (status === "unavailable") {
      return new NextResponse("Sesi tidak dapat diperiksa. Silakan coba lagi.", {
        status: 503,
        headers: { "Cache-Control": "private, no-store" },
      });
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    loginUrl.searchParams.set("redirectTo", pathname + request.nextUrl.search);
    if (status === "expired") loginUrl.searchParams.set("reason", "session-expired");
    const redirect = NextResponse.redirect(loginUrl);
    supabaseResponse.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    redirect.headers.set("Cache-Control", "private, no-store");
    return redirect;
  }

  if (isAuthRoute && user) {
    const dashboardUrl = request.nextUrl.clone();
    dashboardUrl.pathname = "/dashboard";
    dashboardUrl.search = "";
    const redirect = NextResponse.redirect(dashboardUrl);
    supabaseResponse.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    redirect.headers.set("Cache-Control", "private, no-store");
    return redirect;
  }

  return supabaseResponse;
}

