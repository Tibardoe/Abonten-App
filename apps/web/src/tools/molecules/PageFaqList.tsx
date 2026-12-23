import { cn } from "@/components/lib/utils";
import type { PageFaq } from "@abonten/types/toolsType";
import { IoChevronDown } from "react-icons/io5";

/** A page's common questions, each one opening on its answer. */
export default function PageFaqList({
  faqs,
  className,
}: {
  faqs: PageFaq[];
  className?: string;
}) {
  return (
    <div className={cn("divide-y divide-border", className)}>
      {faqs.map((faq) => (
        <details key={faq.question} className="group py-3 first:pt-0 last:pb-0">
          <summary className="flex cursor-pointer list-none items-start justify-between gap-3 font-medium [&::-webkit-details-marker]:hidden">
            <span>{faq.question}</span>
            <IoChevronDown
              aria-hidden
              className="mt-1 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
            />
          </summary>
          <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">
            {faq.answer}
          </p>
        </details>
      ))}
    </div>
  );
}
