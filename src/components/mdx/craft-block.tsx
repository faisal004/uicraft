"use client";

import { Fragment, useState, type ReactNode } from "react";
import { Tabs } from "@base-ui/react/tabs";
import { Code2, Eye } from "lucide-react";

import { TastefulTab, TastefulTabsList } from "@/components/tasteful-tabs";
import { track } from "@/lib/analytics";
import { cn } from "@/lib/utils";

type CraftBlockProps = {
  preview: ReactNode;
  code?: ReactNode;
  /** Set to false when the preview and code draw their own frames, like component demos do. */
  framed?: boolean;
};

const frame = "border border-foreground/10 bg-(--craft-surface)";

export function CraftBlock({ preview, code, framed = true }: CraftBlockProps) {
  const [tab, setTab] = useState<string>("preview");

  return (
    <Tabs.Root
      id="demo"
      value={tab}
      onValueChange={(value) => {
        setTab(String(value));
        track("demo_tab_viewed", { tab: String(value) });
      }}
      className="mt-10 flex scroll-mt-20 flex-col gap-4"
    >
      {code ? (
        <TastefulTabsList aria-label="Demo view">
          <TastefulTab value="preview">
            <Eye aria-hidden="true" />
            Preview
          </TastefulTab>
          <TastefulTab value="code">
            <Code2 aria-hidden="true" />
            Code
          </TastefulTab>
        </TastefulTabsList>
      ) : null}

      {/* Both panels stay in the server HTML so the source is crawlable.
          Remounting on activation lets demos measure themselves once visible. */}
      <Tabs.Panel
        value="preview"
        keepMounted
        className={cn("min-w-0 outline-none", framed && `${frame} craft-preview overflow-hidden`)}
      >
        <Fragment key={tab === "preview" ? "active" : "hidden"}>{preview}</Fragment>
      </Tabs.Panel>
      {code ? (
        <Tabs.Panel
          value="code"
          keepMounted
          className={cn(
            "max-h-[42rem] min-w-0 overflow-y-auto outline-none [&>*:first-child]:mt-0 [&_ol]:max-w-none [&_p]:max-w-none [&_ul]:max-w-none",
            framed && `${frame} p-4 sm:p-6`,
          )}
        >
          <Fragment key={tab === "code" ? "active" : "hidden"}>{code}</Fragment>
        </Tabs.Panel>
      ) : null}
    </Tabs.Root>
  );
}
