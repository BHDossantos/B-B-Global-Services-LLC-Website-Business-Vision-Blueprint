/** Keep service-page intent when a consultation opens the contact form. */
export function serviceContactHref(serviceSlug: string): string {
  return `/contact?service=${encodeURIComponent(serviceSlug)}`;
}

/** A real configured scheduling destination must stay unchanged. */
export function serviceBookingHref(bookingUrl: string, serviceSlug: string): string {
  return bookingUrl === "/contact" ? serviceContactHref(serviceSlug) : bookingUrl;
}
