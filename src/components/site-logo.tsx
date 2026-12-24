import Link from "next/link";

import { Mascot } from "@/components/mascot";

/** Header bars that hold the logo share this height and left padding, so it stays put between pages. */
export const headerBarClassName = "h-14.25 border-b border-foreground/10 px-5";

export function SiteLogo({ onClick }: { onClick?: () => void }) {
  return (
    <Link
      href="/"
      onClick={onClick}
      className="font-heading flex w-fit items-center gap-2.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--craft-accent)"
    >
      <Mascot size={24} className="shrink-0" />
      UICraft
    </Link>
  );
}
