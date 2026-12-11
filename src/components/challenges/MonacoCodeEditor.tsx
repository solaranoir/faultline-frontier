import Editor, { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor/editor/editor.api";
import "monaco-editor/languages/definitions/python/register";
import EditorWorker from "monaco-editor/editor/editor.worker?worker";

import { defineMonacoThemes, MONACO_THEMES } from "../../theme/monaco-themes";
import { useTheme } from "../../theme/ThemeProvider";
import type { CodeEditorProps } from "./CodeEditor";

// Bundle Monaco with the app instead of loading it from a CDN at runtime.
self.MonacoEnvironment = {
  getWorker: () => new EditorWorker(),
};
loader.config({ monaco });

defineMonacoThemes(monaco);

export default function MonacoCodeEditor({
  value,
  onChange,
  label,
  readOnly = false,
}: CodeEditorProps) {
  const { theme } = useTheme();

  return (
    <Editor
      height="24rem"
      language="python"
      theme={MONACO_THEMES[theme].name}
      value={value}
      onChange={(next) => onChange(next ?? "")}
      options={{
        ariaLabel: label,
        readOnly,
        fontSize: 14,
        fontFamily: "'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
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
