import type { ReactNode } from "react";
import { ChevronDownIcon, ChevronRightIcon } from "../components/icons";

export function SectionToggle({ expanded, onToggle, children }: {
  expanded: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <h2>
      <button type="button" className="section-toggle" aria-expanded={expanded} onClick={onToggle}>
        {expanded ? <ChevronDownIcon size={14} /> : <ChevronRightIcon size={14} />}
        {children}
      </button>
    </h2>
  );
}
