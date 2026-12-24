import type { PostHog } from "posthog-js";

const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
const host = process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com";

type Properties = Record<string, string | number | boolean | null | undefined>;

let client: Promise<PostHog> | null = null;

const isLocal = () => /^(localhost|127\.0\.0\.1|\[::1\]|.+\.localhost)$/.test(window.location.hostname);

// Loaded on demand so analytics never holds up the page. Development and localhost stay
// silent, which also keeps the OG capture script out of the numbers.
function load() {
  if (!key || typeof window === "undefined" || process.env.NODE_ENV !== "production" || isLocal()) return null;
  client ??= import("posthog-js").then(({ default: posthog }) => {
    posthog.init(key, { api_host: host, defaults: "2026-08-30" });
    return posthog;
  });
  return client;
}

/** Sends a named event. Does nothing without a PostHog key, and never throws. */
export function track(event: string, properties?: Properties) {
  load()
    ?.then((posthog) => posthog.capture(event, properties))
    .catch(() => {});
}

// The sidebar is matched by its own attribute, since on mobile it renders as a sheet.
function areaOf(element: Element) {
  const area = element.closest<HTMLElement>("[data-track-area], [data-sidebar=sidebar]");
  return area ? (area.dataset.trackArea ?? "sidebar") : "content";
}

function onClick(event: MouseEvent) {
  // auxclick also fires for the right button; only the middle one opens a link.
  if (event.type === "auxclick" && event.button !== 1) return;
  const element = event.target instanceof Element ? event.target.closest("a[href], button") : null;
  if (!element) return;

  const link = element instanceof HTMLAnchorElement ? element : null;
  if (event.type === "auxclick" && !link) return;

  const area = areaOf(element);
  const label = (element.getAttribute("aria-label") || element.textContent || "").trim().slice(0, 100);
  const outbound = !!link && /^https?:$/.test(link.protocol) && link.origin !== window.location.origin;

  if (area === "footer") {
    track("footer_clicked", { label, href: link?.href, outbound, element: link ? "link" : "button" });
  }
  if (outbound) track("outbound_link_clicked", { label, href: link.href, area });
  if (link?.hasAttribute("download")) track("asset_downloaded", { label, href: link.href });
}

// Selecting code and pressing ⌘C. The copy button reports itself.
function onCopy() {
  const selection = window.getSelection();
  const node = selection?.anchorNode;
  const element = node instanceof Element ? node : node?.parentElement;
  const pre = element?.closest("pre");
  if (pre && selection?.toString()) trackCodeCopied(pre, "selection");
}

export function trackCodeCopied(pre: HTMLPreElement, method: "button" | "selection") {
  track("code_copied", {
    method,
    source: pre.closest("#demo") ? "component" : "snippet",
    language: pre.dataset.language,
  });
}

export function startAnalytics() {
  const started = load();
  if (!started) return;
  started.catch(() => {});
  // Capture phase, so demos that stop propagation are still counted.
  document.addEventListener("click", onClick, true);
  document.addEventListener("auxclick", onClick, true);
  document.addEventListener("copy", onCopy, true);
}
