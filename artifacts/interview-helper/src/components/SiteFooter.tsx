import { Link } from "wouter";

export function SiteFooter() {
  return (
    <footer className="border-t border-black/10 bg-[#FAFAF7] px-4 py-3 text-[11px] leading-5 text-black/60">
      <div className="mx-auto flex max-w-6xl flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <p>Picasso AI LLC, 375 Redondo Ave #287, Long Beach, CA 90814</p>
        <nav aria-label="Legal and contact links" className="flex flex-wrap gap-x-4 gap-y-1">
          <Link href="/legal/terms" className="underline underline-offset-2 hover:text-black">Terms</Link>
          <Link href="/legal/privacy" className="underline underline-offset-2 hover:text-black">Privacy</Link>
          <Link href="/sms-disclaimer" className="underline underline-offset-2 hover:text-black">SMS terms</Link>
          <Link href="/legal/contact" className="underline underline-offset-2 hover:text-black">Contact</Link>
          <Link href="/updates" className="underline underline-offset-2 hover:text-black">Updates</Link>
        </nav>
      </div>
    </footer>
  );
}
