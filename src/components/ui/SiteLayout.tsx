import { Outlet } from "react-router-dom";

import { SkipLink } from "./layout";
import { SiteHeader } from "./SiteHeader";

/** Layout route: skip link (first tab stop), header, then the page's <main>. */
export function SiteLayout() {
  return (
    <>
      <SkipLink />
      <SiteHeader />
      <Outlet />
    </>
  );
}
