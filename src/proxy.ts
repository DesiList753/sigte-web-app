import { NextRequest, NextResponse } from "next/server";
import { COOKIE_NAME, verifyToken } from "@/lib/jwt";
import { ANON_COOKIE, anonCookieOptions, newAnonCookieValue, verifyAnonCookie } from "@/lib/session-id";
import { NONCE_HEADER, buildCsp, cspHeaderName, newNonce } from "@/lib/csp";

/**
 * Interceptor de Next.js 16. NO es la frontera de autorización: cada Route
 * Handler revalida sesión, membresía y rol con withTenant/withPlatform
 * (CVE-2025-29927: el middleware se puede eludir). Aquí solo:
 *   - redirige la navegación de páginas protegidas según el rol;
 *   - emite la cookie firmada de sesión anónima del limitador (Fase 8) en las
 *     páginas públicas de autenticación y en /api/auth/*;
 *   - genera la CSP con nonce de cada página (Fase 11).
 */
const PROTECTED = [
  { prefix: "/platform", roles: ["SUPER_ADMIN"] },
  { prefix: "/admin", roles: ["ADMIN"] },
  { prefix: "/guard", roles: ["GUARD", "ADMIN"] },
  { prefix: "/user", roles: ["USER", "GUARD", "ADMIN"] },
  // Cuenta personal (unirse a organizaciones); la página revalida con requireAccount.
  { prefix: "/cuenta", roles: ["USER", "GUARD", "ADMIN"] },
];

const PUBLIC_AUTH = [/^\/login$/, /^\/register$/, /^\/crear-organizacion$/, /^\/forgot-password$/, /^\/reset-password$/, /^\/o\/[^/]+\/(login|registro)$/, /^\/api\/auth\//];

function withAnonCookie(req: NextRequest, res: NextResponse) {
  const current = req.cookies.get(ANON_COOKIE)?.value;
  // Renueva la vigencia (deslizante) o emite una nueva si falta o no es válida.
  res.cookies.set(ANON_COOKIE, verifyAnonCookie(current) ? current! : newAnonCookieValue(), anonCookieOptions());
  return res;
}

/** Continúa la petición con la CSP: Next lee el nonce de la cabecera de la petición. */
function next(req: NextRequest) {
  if (req.nextUrl.pathname.startsWith("/api/")) return NextResponse.next();
  const nonce = newNonce();
  const csp = buildCsp(nonce);
  const headers = new Headers(req.headers);
  headers.set(NONCE_HEADER, nonce);
  headers.set(cspHeaderName(), csp);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set(cspHeaderName(), csp);
  return res;
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (PUBLIC_AUTH.some((re) => re.test(pathname))) return withAnonCookie(req, next(req));

  const match = PROTECTED.find((p) => pathname.startsWith(p.prefix));
  if (!match) return next(req);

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

  return next(req);
}

export const config = {
  matcher: [
    // Todas las páginas (CSP) salvo estáticos, imágenes e íconos; de la API, solo /api/auth (cookie anónima).
    "/((?!api/|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|webmanifest)$).*)",
    "/api/auth/:path*",
  ],
};
