import "server-only";

import fs from "node:fs";
import path from "node:path";

import { CodeBlock } from "@/components/mdx/code-block";

export function RollingCubesSource() {
  const source = fs.readFileSync(
    path.join(process.cwd(), "src/components/rolling-cubes.tsx"),
    "utf8",
  );

  return (
    <div className="not-prose mt-5">
      <p className="mb-2 font-mono text-xs text-(--craft-muted)">
        rolling-cubes.tsx
      </p>
      <CodeBlock className="max-h-160 overflow-auto">
        <code>{source}</code>
      </CodeBlock>
    </div>
  );
}
