import type * as Monaco from "monaco-editor/editor/editor.api";

import type { Theme } from "./theme";

/**
 * Monaco stays dark in both app themes (code surfaces are dark everywhere,
 * docs/adr/0004-themes.md). Each theme sets the editor background to that
 * theme's `code-surface` token; Monaco needs literal hex values, so keep these
 * in step with src/index.css. Contrast is checked in contrast.test.ts.
 */
export const MONACO_THEMES: Record<Theme, { name: string; background: string }> = {
  "high-noon": { name: "faultline-high-noon", background: "#11191F" },
  midnight: { name: "faultline-midnight", background: "#0A1015" },
};

/**
 * vs-dark draws comments in #608B4E, below 4.5:1 on dark backgrounds. VS
 * Code's current comment green (#6A9955) is 5.3:1 or better on both surfaces.
 */
export const MONACO_COMMENT = "#6A9955";

export function defineMonacoThemes(monaco: typeof Monaco) {
  for (const { name, background } of Object.values(MONACO_THEMES)) {
    monaco.editor.defineTheme(name, {
      base: "vs-dark",
      inherit: true,
      rules: [{ token: "comment", foreground: MONACO_COMMENT.slice(1) }],
      colors: { "editor.background": background },
    });
  }
}
