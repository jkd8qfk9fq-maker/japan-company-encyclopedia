// Written out: SITE_URL is known to the build only, and this runs in the browser.
const HOST = "kigyo-hyakka.com";

/**
 * The address the site had before kigyo-hyakka.com (JCE-426). Its pages still answer there, because sending every
 * request through the Worker would spend the daily allowance (JCE-169), but the filing search's files do not exist
 * there and company pages lead away to the new address, which a home-screen app opens in a second window.
 */
export const isOldAddress = (hostname: string): boolean => hostname.endsWith(".workers.dev") || hostname === `www.${HOST}`;

/** The same page at the address of today. */
export function newAddress(location: { pathname: string; search: string; hash: string }): string {
  return `https://${HOST}${location.pathname}${location.search}${location.hash}`;
}
