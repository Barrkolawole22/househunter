export interface NavItem {
  label: string;
  href: string;
  /** Extra path prefixes that should also light this item up as active. */
  also?: string[];
}

const BASE_ITEMS: NavItem[] = [
  { label: "Home", href: "/" },
  { label: "Activity", href: "/watchlist", also: ["/applications"] },
  { label: "Profile", href: "/profile" },
];

const MESSAGES_ITEM: NavItem = { label: "Messages", href: "/messages" };

/**
 * One account type: every logged-in customer can browse, apply AND post, so they all
 * get the "Post" link. Staff (admin/cs) get the plain nav (they use /admin or /cs).
 */
export function getNavItems(role?: "renter" | "occupant" | "admin" | "cs"): NavItem[] {
  if (role === "renter" || role === "occupant") {
    return [
      BASE_ITEMS[0],
      { label: "Post", href: "/post/consent" },
      MESSAGES_ITEM,
      BASE_ITEMS[1],
      BASE_ITEMS[2],
    ];
  }
  return BASE_ITEMS;
}
