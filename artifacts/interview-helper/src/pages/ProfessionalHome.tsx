import { ArrowUpRight } from "lucide-react";
import { Link } from "wouter";
import { AppBrand } from "@/components/AppBrand";
import { StartWorkMenu } from "@/components/StartWorkMenu";
import "./ProfessionalHome.css";

/**
 * The homepage is nine squares, always nine: the Picasso logo is nine objects, and that is the brand's signature
 * (user, Dec 15). Each feature sits on one piece of the logo, in the logo's own order and colors.
 */
const FEATURES = [
  { id: "pablo-ai", piece: "purple", title: "PABLO AI", line: "Ask anything", href: "/pablo" },
  { id: "pablo-prime", piece: "white", title: "PABLO PRIME", line: "Work that runs itself", href: "/business/autopilot" },
  { id: "static", piece: "circle", title: "STATIC", line: "Messages", href: "/comms" },
  { id: "snailforce", piece: "white", title: "SNAILFORCE", line: "Customers", href: "/business/contacts" },
  { id: "calll-home", piece: "blue", title: "CALLL HOME", line: "Calls and dialer", href: "/phone" },
  { id: "spam-spot", piece: "white", title: "SPAM SPOT", line: "Marketing", href: "/marketing" },
  { id: "pise", piece: "triangle", title: "PISE", line: "Video and design", href: "/creative/video" },
  { id: "pablo-deck", piece: "white", title: "PABLO DECK", line: "Build apps", href: "/cyber-deck" },
  { id: "jirassic", piece: "indigo", title: "JIRASSIC", line: "Run the business", href: "/business" },
] as const;

export default function ProfessionalHome() {
  return (
    <main className="home-page">
      <header className="home-header relative shrink-0 px-3 sm:px-4 flex items-center justify-between gap-2 border-b border-black/10">
        <AppBrand />
        <div className="home-header-actions">
          <StartWorkMenu />
        </div>
      </header>

      <section className="home-stage">
        <h1 className="home-title">Make work possible.</h1>

        <nav className="home-nine" aria-label="SALARYMAN features">
          {FEATURES.map(({ id, piece, title, line, href }) => (
            <Link key={id} href={href} className={`home-tile home-tile--${piece}`} data-testid={`home-${id}`}>
              <span className="home-tile-shape" aria-hidden="true" />
              <span className="home-tile-copy">
                <strong>{title}</strong>
                <span>{line}</span>
              </span>
            </Link>
          ))}
        </nav>

        <Link href="/workspace" className="home-start" data-testid="home-start-work">
          START WORK
          <ArrowUpRight aria-hidden="true" />
        </Link>
      </section>
    </main>
  );
}
