import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Edge route protection for admin/dashboard routes.
 * Relies on the lightweight auth presence cookie kept in sync by AuthProvider,
 * while client layout and backend API enforce full JWT + staff RBAC verification.
 */
export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (pathname.startsWith("/dashboard")) {
    const loggedInCookie = request.cookies.get("porasuna_logged_in")?.value;
    if (loggedInCookie !== "1") {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("redirect", `${pathname}${search}`);
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
