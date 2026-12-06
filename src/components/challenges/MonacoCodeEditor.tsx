import Editor, { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor/editor/editor.api";
import "monaco-editor/languages/definitions/python/register";
import EditorWorker from "monaco-editor/editor/editor.worker?worker";

import type { CodeEditorProps } from "./CodeEditor";

// Bundle Monaco with the app instead of loading it from a CDN at runtime.
self.MonacoEnvironment = {
  getWorker: () => new EditorWorker(),
};
loader.config({ monaco });

// vs-dark draws comments in #608B4E, 4.2:1 on its #1E1E1E background, below
// WCAG AA's 4.5:1. Inherit everything else and use VS Code's current comment
// green (#6A9955, 5.0:1).
const THEME = "faultline-dark";
monaco.editor.defineTheme(THEME, {
  base: "vs-dark",
  inherit: true,
  rules: [{ token: "comment", foreground: "6A9955" }],
  colors: {},
});

export default function MonacoCodeEditor({
  value,
  onChange,
  label,
  readOnly = false,
}: CodeEditorProps) {
  return (
    <Editor
      height="24rem"
      language="python"
      theme={THEME}
      value={value}
      onChange={(next) => onChange(next ?? "")}
      options={{
        ariaLabel: label,
        readOnly,
        fontSize: 14,
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        // The default "dimmed" final line number fails WCAG AA contrast (axe
        // color-contrast) whenever a short starter's last line is on screen.
        renderFinalNewline: "on",
        tabSize: 4,
        insertSpaces: true,
        wordWrap: "off",
        automaticLayout: true,
        accessibilitySupport: "auto",
      }}
    />
  );
}
