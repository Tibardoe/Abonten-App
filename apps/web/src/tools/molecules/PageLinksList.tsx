import { cn } from "@/components/lib/utils";
import type { PageLink } from "@abonten/types/toolsType";
import { FiArrowUpRight } from "react-icons/fi";

/**
 * A page's links (docs/architecture/business-tools.md): labelled,
 * https only (checked when saved), opened in a new tab and never vouched
 * for (nofollow ugc).
 */
export default function PageLinksList({
  links,
  className,
}: {
  links: PageLink[];
  className?: string;
}) {
  return (
    <ul className={cn("flex flex-wrap gap-2", className)}>
      {links.map((link) => (
        <li key={`${link.label}:${link.url}`}>
          <a
            href={link.url}
            target="_blank"
            rel="noreferrer noopener nofollow ugc"
            className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-sm font-medium transition-colors hover:bg-accent"
          >
            <span className="truncate">{link.label}</span>
            <FiArrowUpRight className="shrink-0" aria-hidden />
          </a>
        </li>
      ))}
    </ul>
  );
}
