import { NextRequest, NextResponse } from "next/server";
import { COOKIE_NAME, verifyToken } from "@/lib/jwt";
import { ANON_COOKIE, anonCookieOptions, newAnonCookieValue, verifyAnonCookie } from "@/lib/session-id";

/**
 * Interceptor de Next.js 16. NO es la frontera de autorización: cada Route
 * Handler revalida sesión, membresía y rol con withTenant/withPlatform
 * (CVE-2025-29927: el middleware se puede eludir). Aquí solo:
 *   - redirige la navegación de páginas protegidas según el rol;
 *   - emite la cookie firmada de sesión anónima del limitador (Fase 8) en las
 *     páginas públicas de autenticación y en /api/auth/*.
 */
const PROTECTED = [
  { prefix: "/platform", roles: ["SUPER_ADMIN"] },
  { prefix: "/admin", roles: ["ADMIN"] },
  { prefix: "/guard", roles: ["GUARD", "ADMIN"] },
  { prefix: "/user", roles: ["USER", "GUARD", "ADMIN"] },
];

const PUBLIC_AUTH = [/^\/login$/, /^\/register$/, /^\/crear-organizacion$/, /^\/forgot-password$/, /^\/reset-password$/, /^\/o\/[^/]+\/(login|registro)$/, /^\/api\/auth\//];

function withAnonCookie(req: NextRequest, res: NextResponse) {
  const current = req.cookies.get(ANON_COOKIE)?.value;
  // Renueva la vigencia (deslizante) o emite una nueva si falta o no es válida.
  res.cookies.set(ANON_COOKIE, verifyAnonCookie(current) ? current! : newAnonCookieValue(), anonCookieOptions());
  return res;
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (PUBLIC_AUTH.some((re) => re.test(pathname))) return withAnonCookie(req, NextResponse.next());

  const match = PROTECTED.find((p) => pathname.startsWith(p.prefix));
  if (!match) return NextResponse.next();

  const token = req.cookies.get(COOKIE_NAME)?.value;
  const session = token ? await verifyToken(token) : null;
  if (!session) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  if (!match.roles.includes(session.role)) {
    const url = req.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/platform/:path*",
    "/admin/:path*",
    "/guard/:path*",
    "/user/:path*",
    "/login",
    "/register",
    "/crear-organizacion",
    "/forgot-password",
    "/reset-password",
    "/o/:slug/login",
    "/o/:slug/registro",
    "/api/auth/:path*",
  ],
};
