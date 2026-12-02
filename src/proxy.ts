import { NextResponse, type NextRequest } from "next/server";

// Optimistic check only: real session validation happens server-side.
export function proxy(req: NextRequest) {
  if (!req.cookies.get("pult_session")?.value) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(req.nextUrl.pathname + req.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/app/:path*"] };
