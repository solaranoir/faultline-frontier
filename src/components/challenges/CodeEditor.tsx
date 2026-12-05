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
    <div className="overflow-hidden rounded-panel border border-ff-border bg-ff-code-surface">
      <Suspense
        fallback={
          <p role="status" className="h-96 p-4 text-caption text-ff-code-text">

            Loading editor…
          </p>
        }
      >
        <MonacoCodeEditor {...props} />
      </Suspense>
    </div>
  );
}
