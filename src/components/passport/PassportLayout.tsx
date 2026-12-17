import { Suspense } from "react";
import { NavLink, Outlet } from "react-router-dom";

import { Icon } from "../ui/Icon";
import { PageMain } from "../ui/layout";
import { RECORD_NOTICE } from "./labels";
import { PASSPORT_SECTIONS } from "./paths";
import { PassportProvider } from "./PassportContext";
import { usePassport } from "./passport-state";

const sectionClass = ({ isActive }: { isActive: boolean }) =>
  [
    "flex min-h-11 items-center rounded-control px-3 font-semibold underline-offset-8",
    isActive ? "bg-ff-selected text-ff-text underline decoration-2" : "text-ff-accent hover:underline",
  ].join(" ");

/**
 * The passport's sections (P6-06-10). From 1280px a sidebar; from 1024px a
 * narrower one; from 768px a row of tabs above the page; below 768px the
 * same links wrap, so nothing scrolls sideways at 320px.
 */
function SectionNav() {
  return (
    <nav aria-label="Passport sections" className="print:hidden">
      <ul className="flex flex-wrap gap-1 border-b border-ff-border pb-2 lg:flex-col lg:border-b-0 lg:pb-0">
        {PASSPORT_SECTIONS.map((section) => (
          <li key={section.to}>
            <NavLink to={section.to} end={section.end} className={sectionClass}>
              {section.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Notices that apply to every passport page: unknown progress, and storage that can't keep awards (P6-06-11). */
function PassportNotices() {
  const { loadStatus, mode, issueFailure } = usePassport();
  const notices: { key: string; title: string; text: string }[] = [];
  if (loadStatus !== "loaded") {
    notices.push({
      key: "progress",
      title: "Progress unavailable.",
      text: "Your saved progress couldn't be read in this browser, so the passport shows nothing as earned or missing rather than guess. Your lessons still work as usual.",
    });
  }
  if (mode.kind === "volatile") {
    notices.push({
      key: "volatile",
      title: "Not saved in this browser.",
      text: "This browser won't let the passport store anything, so awards and notes last only until you close the page.",
    });
  }
  if (mode.kind === "read-only") {
    notices.push({
      key: "read-only",
      title: "Passport records left untouched.",
      text:
        mode.reason === "newer-version"
          ? "They were saved by a newer version of Faultline Frontier. They're kept as they are, and nothing new is recorded until you use that version again."
          : "They couldn't be read, so they're kept as they are instead of being overwritten, and nothing new is recorded.",
    });
  }
  if (issueFailure === "quota" || issueFailure === "budget") {
    notices.push({
      key: "full",
      title: "Storage is full.",
      text: "A new award couldn't be recorded because this browser's storage is full. Nothing already recorded was changed.",
    });
  }
  if (notices.length === 0) return null;
  return (
    <div className="space-y-2 print:hidden">
      {notices.map((notice) => (
        <p key={notice.key} className="flex items-start gap-2 rounded-panel border border-ff-border bg-ff-surface p-4 text-body">
          <Icon name="info" className="mt-1 shrink-0" />
          <span>
            <strong className="font-semibold">{notice.title}</strong> {notice.text}
          </span>
        </p>
      ))}
    </div>
  );
}

/**
 * The Field Passport (7.6, issue 91): every passport route renders inside
 * this layout, which owns the shared evaluation and the section navigation.
 */
export default function PassportLayout() {
  return (
    <PassportProvider>
      {/* Printing (issue 119): only the page itself prints, edge to edge of the paper's margins. */}
      <PageMain width="wide" className="space-y-6 print:max-w-none print:px-0 print:py-0">
        <header className="space-y-2 print:hidden">
          <p className="font-mono text-meta uppercase tracking-wide text-ff-muted">Field Passport</p>
          <p className="text-caption text-ff-muted">{RECORD_NOTICE}</p>
        </header>
        <div className="grid gap-6 lg:grid-cols-[12rem_minmax(0,1fr)] xl:grid-cols-[14rem_minmax(0,1fr)] print:block">
          <SectionNav />
          <div className="min-w-0 space-y-6">
            <PassportNotices />
            <Suspense fallback={<p role="status" className="text-ff-muted">Loading…</p>}>
              <Outlet />
            </Suspense>
          </div>
        </div>
      </PageMain>
    </PassportProvider>
  );
}
