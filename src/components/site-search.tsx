"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { track } from "@/lib/analytics";
import { cn } from "@/lib/utils";

export type SearchEntry = {
  title: string;
  href: string;
  description: string;
  section: string;
  category: string;
};

const normalize = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function score(entry: SearchEntry, words: string[]) {
  const title = normalize(entry.title);
  const rest = normalize(`${entry.section} ${entry.category} ${entry.description}`);
  let total = 0;
  for (const word of words) {
    if (title.startsWith(word)) total += 6;
    else if (title.includes(` ${word}`)) total += 5;
    else if (title.includes(word)) total += 3;
    else if (rest.includes(word)) total += 1;
    else return 0;
  }
  return total;
}

/** Finds components and lab crafts by name, technique, or description. Opens with ⌘K, Ctrl K, or /. */
export function SiteSearch({ entries }: { entries: SearchEntry[] }) {
  const router = useRouter();
  const listId = useId();
  const listRef = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const words = normalize(query).split(" ").filter(Boolean);
  const results = words.length
    ? entries
        .map((entry) => ({ entry, score: score(entry, words) }))
        .filter((result) => result.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((result) => result.entry)
    : entries;

  function change(next: boolean) {
    if (!next && words.length && !results.length) track("search_no_results", { query });
    setOpen(next);
    if (next) {
      setQuery("");
      setActive(0);
    }
  }

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (!event.key) return;
      const typing = (event.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]");
      const shortcut = event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey);
      if (!shortcut && (event.key !== "/" || typing || event.metaKey || event.ctrlKey || event.altKey)) return;
      event.preventDefault();
      setQuery("");
      setActive(0);
      setOpen(true);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    listRef.current?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest" });
  }, [active, query]);

  function visit(entry: SearchEntry | undefined) {
    if (!entry) return;
    setOpen(false);
    track("search_result_selected", { query, title: entry.title, href: entry.href, section: entry.section });
    router.push(entry.href);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") visit(results[active]);
    else if (event.key === "ArrowDown") setActive((active + 1) % Math.max(results.length, 1));
    else if (event.key === "ArrowUp") setActive((active - 1 + results.length) % Math.max(results.length, 1));
    else return;
    event.preventDefault();
  }

  return (
    <>
      <button
        type="button"
        aria-label="Search"
        aria-keyshortcuts="Meta+K Control+K /"
        onClick={() => change(true)}
        className="flex size-9 items-center justify-center gap-2.5 text-[13px] text-foreground/70 transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--craft-accent) md:w-64 md:justify-start md:border md:border-foreground/10 md:bg-(--craft-surface) md:px-3 md:text-foreground/55 md:hover:border-foreground/25"
      >
        <Search className="size-4 shrink-0 md:size-3.5" aria-hidden="true" />
        <span className="max-md:hidden">Search</span>
        <kbd className="ml-auto font-mono text-[11px] text-foreground/45 max-md:hidden">⌘K</kbd>
      </button>

      <Dialog open={open} onOpenChange={change}>
        <DialogContent
          showCloseButton={false}
          className="top-[12dvh] translate-y-0 gap-0 overflow-hidden rounded-none bg-(--craft-page) p-0 text-foreground shadow-2xl sm:max-w-lg"
        >
          <DialogTitle className="sr-only">Search components and the lab</DialogTitle>
          <div className="flex items-center gap-3 border-b border-foreground/10 px-4">
            <Search className="size-4 shrink-0 text-foreground/45" aria-hidden="true" />
            <input
              autoFocus
              role="combobox"
              aria-expanded="true"
              aria-controls={listId}
              aria-activedescendant={results[active] ? `${listId}-${active}` : undefined}
              aria-label="Search components and the lab"
              autoComplete="off"
              spellCheck={false}
              placeholder="Search components and the lab"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
              className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-foreground/45 sm:text-sm"
            />
          </div>
          <ul ref={listRef} id={listId} role="listbox" aria-label="Results" className="max-h-[min(24rem,60dvh)] overflow-y-auto p-1.5">
            {results.map((entry, index) => (
              <li
                key={entry.href}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                onPointerMove={() => setActive(index)}
                onClick={() => visit(entry)}
                className={cn(
                  "flex cursor-pointer items-center justify-between gap-4 px-3 py-2.5 text-sm",
                  index === active && "bg-(--craft-accent-soft) text-(--craft-accent)",
                )}
              >
                <span className="truncate">{entry.title}</span>
                <span className="shrink-0 text-xs text-foreground/50">
                  {entry.section} · {entry.category}
                </span>
              </li>
            ))}
          </ul>
          <p role="status" className={results.length ? "sr-only" : "px-4 pt-3 pb-8 text-center text-sm text-foreground/55"}>
            {results.length ? `${results.length} results` : `Nothing found for “${query}”`}
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
}
