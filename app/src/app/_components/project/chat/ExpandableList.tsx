"use client";

import type { ReactNode } from "react";
import { Children } from "react";
import { useState } from "react";
import { ChevronIcon } from "../Icons";

type ExpandableListProps = {
    label: string;
    children: ReactNode;
    className?: string;
    defaultExpanded?: boolean;
};

const ExpandableList = ({
    label,
    children,
    className = "",
    defaultExpanded = true,
}: ExpandableListProps) => {
    const [expanded, setExpanded] = useState(defaultExpanded);

    return (
        <section className={className}>
            <button
                type="button"
                aria-expanded={expanded}
                className="hover:bg-plate-elapsed focus-visible:outline-signal flex min-h-9 w-full items-center justify-between py-1 pr-5 pl-4 text-left text-sm font-bold outline-offset-[-3px] font-stretch-125% focus-visible:outline-2"
                onClick={() => setExpanded((isExpanded) => !isExpanded)}
            >
                <span>{label}</span>
                <ChevronIcon
                    className={`text-plate-muted h-3.5 w-3.5 transition-transform motion-reduce:transition-none ${expanded ? "rotate-90" : ""}`}
                />
            </button>

            {expanded && (
                <ul>
                    {Children.map(children, (child) => (
                        <li>{child}</li>
                    ))}
                </ul>
            )}
        </section>
    );
};

export default ExpandableList;
