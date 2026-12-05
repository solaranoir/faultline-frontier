import { lazy, Suspense } from "react";

export type CodeEditorProps = {
  value: string;
  onChange: (value: string) => void;
  /** Accessible name for the editor. */
  label: string;
  readOnly?: boolean;
};

// Monaco is large; load it only on challenge pages.
const MonacoCodeEditor = lazy(() => import("./MonacoCodeEditor"));

export function CodeEditor(props: CodeEditorProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-white/10 bg-[#1e1e1e]">
      <Suspense
        fallback={
          <p role="status" className="h-96 p-4 text-sm text-frontier-text/70">
            Loading editor…
          </p>
        }
      >
        <MonacoCodeEditor {...props} />
      </Suspense>
    </div>
  );
}
