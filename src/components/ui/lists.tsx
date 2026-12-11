import type { ReactNode } from "react";
import { Link, type LinkProps } from "react-router-dom";

type ItemListProps = {
  items: ReactNode[];
  /** Numbered when order matters (steps); bulleted otherwise. */
  ordered?: boolean;
  className?: string;
};

/**
 * Objectives, prerequisites and similar lists: real <ul>/<ol>, markers
 * outside the text so wrapped lines align, long words break instead of
 * overflowing.
 */
export function ItemList({ items, ordered = false, className = "" }: ItemListProps) {
  const List = ordered ? "ol" : "ul";
  return (
    <List
      className={`space-y-2 pl-6 [overflow-wrap:anywhere] ${ordered ? "list-decimal" : "list-disc"} ${className}`}
    >
      {items.map((item, index) => (
        <li key={index} className="pl-1">
          {item}
        </li>
      ))}
    </List>
  );
}

type TextLinkProps = Omit<LinkProps, "className"> & { className?: string };

/** An in-text router link: accent colour, always underlined, visible focus. */
export function TextLink({ className = "", ...rest }: TextLinkProps) {
  return (
    <Link
      {...rest}
      className={`text-ff-accent underline underline-offset-4 hover:decoration-2 ${className}`}
    />
  );
}
