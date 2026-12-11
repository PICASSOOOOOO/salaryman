import { useMemo, useState } from "react";
import changelog from "@/changelog.json";

type Release = {
  version: string;
  date: string;
  commitHash?: string | null;
  changes: string[];
};

const releases = [...(changelog as Release[])].reverse();

export default function UpdatesPage() {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return releases;
    return releases.filter((release) =>
      `${release.version} ${release.date} ${release.changes.join(" ")}`
        .toLowerCase()
        .includes(needle),
    );
  }, [query]);

  return (
    <main className="min-h-screen bg-[#FAFAF7] px-4 py-10 text-black sm:px-6">
      <div className="mx-auto max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-black/50">SALARYMAN</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Updates</h1>
        <p className="mt-2 text-sm text-black/60">
          Every release and patch recorded in the project changelog.
        </p>

        <label htmlFor="updates-search" className="sr-only">Search updates</label>
        <input
          id="updates-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search versions or changes"
          className="mt-6 w-full rounded-md border border-black/20 bg-white px-3 py-3 text-base outline-none focus:border-black"
        />
        <p className="mt-2 text-xs text-black/50" aria-live="polite">
          Showing {filtered.length} of {releases.length} releases
        </p>

        <section aria-label="Release history" className="mt-5 space-y-2">
          {filtered.map((release, index) => (
            <details
              key={`${release.version}-${release.date}-${index}`}
              open={index === 0 && !query.trim()}
              className="group border border-black/15 bg-white"
            >
              <summary className="flex min-h-12 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-3 py-3 sm:px-4">
                <span className="font-semibold">{release.version}</span>
                <time dateTime={release.date} className="text-xs text-black/55">{release.date}</time>
                <span className="ml-auto text-xs text-black/45">
                  {release.changes.length} {release.changes.length === 1 ? "patch" : "patches"}
                </span>
              </summary>
              <ul className="space-y-2 border-t border-black/10 px-4 py-3 text-sm leading-6 text-black/75">
                {release.changes.map((change, changeIndex) => (
                  <li key={`${changeIndex}-${change}`} className="list-disc ml-4">{change}</li>
                ))}
              </ul>
            </details>
          ))}
          {filtered.length === 0 && (
            <p className="border border-dashed border-black/20 px-4 py-8 text-center text-sm text-black/55">
              No updates match that search.
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
