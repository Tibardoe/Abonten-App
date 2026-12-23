/**
 * Notices about the reader's own seller account — their money, their shop's
 * orders and items. Without a team on the notice (a team member's copy
 * carries `team_id`), tapping one switches "Managing as" back to the person
 * first, so it never opens a team's Finances or shop. One rule for the web
 * bell, the push / email landing route and the app.
 */
const OWN_ACCOUNT_NOTICE_KINDS: ReadonlySet<string> = new Set([
  "payout",
  "shop_sale",
  "shop_product",
]);

export function opensAsOwnAccount(kind: unknown): boolean {
  return typeof kind === "string" && OWN_ACCOUNT_NOTICE_KINDS.has(kind);
}
