/**
 * The Markdown portfolio (7.6, issue 119; P6-07-06), following the kit's
 * `templates/portfolio.md`. Its headings are fixed and always present, so
 * two portfolios diff cleanly. Every piece of text that isn't the template's
 * own is escaped, so a reflection holding HTML or Markdown shows as written
 * and does nothing.
 */

export type PortfolioLine = { title: string; detail: string[] };

export type Portfolio = {
  name?: string;
  exportedAt: string;
  qualifications: PortfolioLine[];
  competencies: PortfolioLine[];
  experiments: PortfolioLine[];
  /** Route seals (decision issue 383, item 4). */
  expeditions: PortfolioLine[];
  /** Present only when the learner chose to include them. */
  reflections?: { text: string; detail: string[] }[];
};

export const PORTFOLIO_DISCLAIMER = "Internal learning record; not independently authenticated or externally accredited.";

/** Characters that mean something anywhere in a line: emphasis, code, links, HTML, entities, tables. */
const INLINE = /[\\`*_{}[\]<>|~&]/g;

/** Escapes one line of text: Markdown and HTML both read it as plain text. */
export function escapeMarkdown(text: string): string {
  return text
    .replace(INLINE, (char) => `\\${char}`)
    .replace(/^(\s*)([#+\-=])/, "$1\\$2")
    .replace(/^(\s*\d+)([.)])/, "$1\\$2");
}

/** Escapes text that may span lines, keeping its line breaks as hard breaks. */
const escapeBlock = (text: string) =>
  text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => escapeMarkdown(line.trimEnd()))
    .join("  \n");

const item = ({ title, detail }: PortfolioLine) => `- ${[title, ...detail].map(escapeMarkdown).join(" / ")}`;

const section = (heading: string, lines: PortfolioLine[], none: string) =>
  [`## ${heading}`, "", ...(lines.length > 0 ? lines.map(item) : [none]), ""].join("\n");

export function portfolioMarkdown(portfolio: Portfolio): string {
  const parts = [
    "# Faultline Frontier engineering portfolio",
    "",
    PORTFOLIO_DISCLAIMER,
    "",
    ...(portfolio.name ? [`Prepared for: ${escapeMarkdown(portfolio.name)}`, ""] : []),
    `Exported: ${escapeMarkdown(portfolio.exportedAt)}`,
    "",
    section("Qualifications", portfolio.qualifications, "None recorded."),
    section("Competencies", portfolio.competencies, "None assessed yet."),
    section("Experiments", portfolio.experiments, "No lab runs recorded."),
    section("Expeditions", portfolio.expeditions, "None recorded."),
  ];
  if (portfolio.reflections) {
    parts.push("## Reflections (optional, self-reported)", "");
    if (portfolio.reflections.length === 0) parts.push("None written.", "");
    for (const reflection of portfolio.reflections) {
      parts.push(`### ${reflection.detail.map(escapeMarkdown).join(" / ")}`, "", escapeBlock(reflection.text), "");
    }
  }
  return `${parts.join("\n").trimEnd()}\n`;
}
