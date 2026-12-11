import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { lessonDiagrams } from "../../content/diagrams";
import { NO_PRESENTATION, presentation as registry, resolvePresentation } from "../../content/presentation";
import { learningPath } from "../../content/registry";
import type { ContentBlock } from "../../schemas/lesson";
import { CodeExample } from "./CodeExample";
import { ManualRenderer } from "./ManualRenderer";

// Whitespace-free: a heading split from its paragraph loses only the space between them.
const squash = (text: string) => text.replace(/\s+/g, "");
const none = NO_PRESENTATION;

describe("ManualRenderer keeps every lesson's content", () => {
  it.each(learningPath.map((module) => [module.lesson.slug, module.lesson] as const))(
    "%s renders every block, in order, with its original text",
    (slug, lesson) => {
      const { container } = render(
        <ManualRenderer blocks={lesson.content} presentation={resolvePresentation(slug, lesson.content)} />
      );
      const rendered = squash(container.textContent ?? "");
      let from = 0;
      for (const block of lesson.content) {
        const text = squash(block.type === "code" ? block.code : block.content);
        const at = rendered.indexOf(text, from);
        expect(at, `${slug}: block "${text.slice(0, 40)}…" missing or out of order`).toBeGreaterThanOrEqual(from);
        from = at + text.length;
      }
      // Code is shown byte for byte.
      const codes = Array.from(container.querySelectorAll("pre code")).map((node) => node.textContent);
      expect(codes).toEqual(lesson.content.flatMap((block) => (block.type === "code" ? [block.code] : [])));
    }
  );

  it("turns each approved section opener into a heading with its anchor", () => {
    const lesson = learningPath.find((module) => module.lesson.slug === "data-distribution-and-repair")!.lesson;
    const resolved = resolvePresentation(lesson.slug, lesson.content);
    render(<ManualRenderer blocks={lesson.content} presentation={resolved} />);
    const headings = screen.getAllByRole("heading", { level: 2 });
    expect(headings.map((heading) => heading.textContent)).toEqual(resolved.sections.map((section) => section.blockStart));
    for (const section of resolved.sections) expect(document.getElementById(section.id)).toContainElement(screen.getByText(section.blockStart));
  });

  it("places every registered diagram after its block, once", () => {
    for (const [slug, entry] of Object.entries(registry)) {
      const lesson = learningPath.find((module) => module.lesson.slug === slug)!.lesson;
      const { container, unmount } = render(
        <ManualRenderer blocks={lesson.content} presentation={resolvePresentation(slug, lesson.content)} />
      );
      for (const { diagram } of entry.diagrams ?? []) {
        const figure = container.querySelector(`#diagram-${diagram}`);
        expect(figure, `${slug}: ${diagram}`).not.toBeNull();
        expect(within(figure as HTMLElement).getByRole("img", { name: lessonDiagrams[diagram].spec.title })).toBeInTheDocument();
      }
      unmount();
    }
  });

  it("styles the lessons' own lead-ins without changing their words", () => {
    const blocks: ContentBlock[] = [
      { type: "text", content: "MISSION: Hold the line." },
      { type: "text", content: "INTERVIEW: Why fence?" },
      { type: "callout", variant: "important", content: "PRINCIPLE: Fence at the store." },
    ];
    const { container } = render(<ManualRenderer blocks={blocks} presentation={none} />);
    expect(container.querySelector('[data-style="journal"]')).toHaveTextContent("MISSION: Hold the line.");
    expect(container.querySelector('[data-style="field-note"]')).toHaveTextContent("INTERVIEW: Why fence?");
    expect(screen.getByText("Takeaway")).toBeInTheDocument();
    expect(screen.getByRole("complementary")).toHaveTextContent("PRINCIPLE: Fence at the store.");
  });

  it("never injects HTML from text or code", () => {
    const blocks: ContentBlock[] = [
      { type: "text", content: "<script>window.hacked = 1</script><img src=x onerror=alert(1)>" },
      { type: "code", language: "python", code: 'html = "<script>alert(1)</script>"' },
    ];
    const { container } = render(<ManualRenderer blocks={blocks} presentation={none} />);
    expect(container.querySelector("script, img")).toBeNull();
    expect(container).toHaveTextContent("<script>window.hacked = 1</script>");
    expect(container.querySelector("pre code")).toHaveTextContent('html = "<script>alert(1)</script>"');
  });
});

describe("CodeExample", () => {
  it("highlights Python with token spans, and the text stays the source", () => {
    const code = "def f(x):\n    return len(x)  # count";
    const { container } = render(<CodeExample code={code} language="python" />);
    const kinds = Array.from(container.querySelectorAll("[data-token]")).map((node) => node.getAttribute("data-token"));
    expect(kinds).toEqual(expect.arrayContaining(["keyword", "definition", "builtin", "comment"]));
    expect(container.querySelector("pre code")!.textContent).toBe(code);
  });

  it("falls back to plain text for a language it doesn't know", () => {
    const { container } = render(<CodeExample code="fn main() {}" language="rust" />);
    expect(container.querySelector("[data-token]")).toBeNull();
    expect(container.querySelector("pre code")!.textContent).toBe("fn main() {}");
  });

  it("copies the exact source: tabs, trailing spaces and blank lines", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const code = "def f():\n\treturn 1   \n\n\n# end\t\n";
    render(<CodeExample code={code} language="python" />);
    await user.click(screen.getByRole("button", { name: "Copy Python code" }));
    expect(writeText).toHaveBeenCalledWith(code);
  });
});

describe("comparisons, annotations and definitions", () => {
  const py = (source: string, explanation?: string): ContentBlock => ({ type: "code", language: "python", code: source, explanation });
  const blocks: ContentBlock[] = [
    { type: "text", content: "A retry key is a stable token sent with every retry." },
    py("# unsafe\nif not seen(key):\n    insert(key)", "Two requests can both pass."),
    py("# safe\nupsert(key)"),
    { type: "text", content: "After." },
  ];
  const presentation = {
    ...NO_PRESENTATION,
    comparisons: new Map([[1, { blockIndex: 1, codeStart: "# unsafe", secondStart: "# safe", labels: ["Check, then insert", "Upsert"] as const }]]),
    annotations: new Map([[1, [{ blockIndex: 1, codeStart: "# unsafe", line: 2, lineStart: "if not", note: "Both requests can see nothing here." }]]]),
    definitions: new Map([[0, { blockIndex: 0, blockStart: "A retry key", term: "retry key" }]]),
  };

  it("shows a comparison as a labelled group, in lesson order, with both snippets intact", () => {
    const { container } = render(<ManualRenderer blocks={blocks} presentation={presentation} />);
    const group = screen.getByRole("group", { name: "Comparison: Check, then insert and Upsert" });
    const codes = within(group).getAllByRole("figure").map((figure) => figure.querySelector("pre code")!.textContent);
    expect(codes).toEqual(["# unsafe\nif not seen(key):\n    insert(key)", "# safe\nupsert(key)"]);
    expect(container.querySelectorAll("pre code")).toHaveLength(2);
    expect(squash(container.textContent!).indexOf("After.")).toBeGreaterThan(squash(container.textContent!).indexOf("upsert(key)"));
  });

  it("marks an annotated line and lists its note by line number, without touching the code text", () => {
    const { container } = render(<ManualRenderer blocks={blocks} presentation={presentation} />);
    expect(container.querySelector("[data-annotated-line]")).toHaveAttribute("data-annotated-line", "2");
    expect(container.querySelector("[data-annotated-line]")).toHaveTextContent("if not seen(key):");
    const notes = screen.getByRole("list", { name: "Notes on this code" });
    expect(notes).toHaveTextContent("Line 2: Both requests can see nothing here.");
    expect(container.querySelector("pre code")!.textContent).toBe("# unsafe\nif not seen(key):\n    insert(key)");
  });

  it("shows a definition with the term and the lesson's text unchanged", () => {
    render(<ManualRenderer blocks={blocks} presentation={presentation} />);
    expect(screen.getByRole("term")).toHaveTextContent("Definition: retry key");
    expect(screen.getByRole("definition")).toHaveTextContent(/^A retry key is a stable token sent with every retry\.$/);
  });

  it("renders the registered comparisons on the real lessons", () => {
    for (const [slug, entry] of Object.entries(registry)) {
      for (const comparison of entry.comparisons ?? []) {
        const lesson = learningPath.find((module) => module.lesson.slug === slug)!.lesson;
        const { unmount } = render(
          <ManualRenderer blocks={lesson.content} presentation={resolvePresentation(slug, lesson.content)} />
        );
        expect(screen.getByRole("group", { name: `Comparison: ${comparison.labels[0]} and ${comparison.labels[1]}` })).toBeInTheDocument();
        unmount();
      }
    }
  });
});
