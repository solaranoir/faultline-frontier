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
      theme="vs-dark"
      value={value}
      onChange={(next) => onChange(next ?? "")}
      options={{
        ariaLabel: label,
        readOnly,
        fontSize: 14,
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        tabSize: 4,
        insertSpaces: true,
        wordWrap: "off",
        automaticLayout: true,
        accessibilitySupport: "auto",
      }}
    />
  );
}
