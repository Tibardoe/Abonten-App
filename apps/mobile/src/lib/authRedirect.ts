// Where to send the user once they finish signing in, when they were bounced
// out of a protected screen. The web equivalent is the `?next=` query param
// that `getSignInUrl(pathname)` builds and `/auth/signin` consumes; here it's
// a module-level slot the route guard in app/_layout.tsx writes and reads.

let pending: string | null = null;

export function setPendingRedirect(path: string): void {
  pending = path;
}

export function consumePendingRedirect(): string | null {
  const value = pending;
  pending = null;
  return value;
}

// A sign-out the person asked for (SessionProvider.signOut) ends on Home,
// never on the sign-in screen: whatever screen is left showing when the
// session goes, the route guard reads this and goes Home instead. A session
// that ends any other way (expired, revoked) still goes to sign-in.
let signedOutAt = 0;

export function noteSignOut(): void {
  signedOutAt = Date.now();
}

export function justSignedOut(): boolean {
  return Date.now() - signedOutAt < 5_000;
}

// Screens that require a session. Anything not listed here renders for
// signed-out visitors too, matching the web app's public-route allowlist
// (`/`, `/events`, `/explore`, `/places`, `/search`, public profiles).
const PROTECTED_PREFIXES = [
  "/tickets",
  "/ticket/",
  "/wallet",
  "/messages",
  "/account",
  "/notifications",
  "/checkout",
  "/organizer",
  "/settings",
  "/safety",
  // A person's shop orders (the shop pages and items stay public).
  "/orders",
  // Creating a place/event needs a session; the public detail routes
  // (`/place/<id>`, `/event/<id>`) stay open — these prefixes only match
  // the literal `/place/new` and `/event/new`.
  "/place/new",
  "/event/new",
] as const;

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) =>
      pathname === prefix ||
      pathname === prefix.replace(/\/$/, "") ||
      pathname.startsWith(prefix.endsWith("/") ? prefix : `${prefix}/`),
  );
}
