"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { TOOLTIP_CLASS_NAME, TOOLTIP_DELAY_MS } from "~/app/lib/tooltip";

// opens upwards when there's less room than this below
const MIN_SPACE_BELOW_PX = 120;

const findAnchor = (target: EventTarget | null) =>
    target instanceof Element ? target.closest<HTMLElement>("[data-tooltip]") : null;

const getPosition = (anchor: HTMLElement, x: number): CSSProperties => {
    const rect = anchor.getBoundingClientRect();
    const { clientWidth, clientHeight } = document.documentElement;
    return {
        ...(x > clientWidth / 2 ? { right: clientWidth - x } : { left: x }),
        ...(clientHeight - rect.bottom >= MIN_SPACE_BELOW_PX
            ? { top: rect.bottom + 4 }
            : { bottom: clientHeight - rect.top + 4 }),
    };
};

/**
 * Rendered once, in the root layout. Shows the text of any element's `data-tooltip` attribute,
 * use that instead of `title` so every tooltip has the same look and delay.
 */
const Tooltip = () => {
    const [tooltip, setTooltip] = useState<{ text: string; position: CSSProperties } | null>(null);

    useEffect(() => {
        let anchor: HTMLElement | null = null;
        let pointerX = 0;
        let timer: ReturnType<typeof setTimeout> | undefined;

        const hide = () => {
            clearTimeout(timer);
            setTooltip(null);
        };

        const show = (x: number) => {
            const text = anchor?.isConnected && anchor.dataset.tooltip;
            if (anchor && text) setTooltip({ text, position: getPosition(anchor, x) });
        };

        const handlePointerOver = (e: PointerEvent) => {
            if (e.pointerType === "touch") return;
            const next = findAnchor(e.target);
            if (next === anchor) return;
            hide();
            anchor = next;
            if (anchor) timer = setTimeout(() => show(pointerX), TOOLTIP_DELAY_MS);
        };

        const handlePointerMove = (e: PointerEvent) => {
            pointerX = e.clientX;
        };

        const handlePointerLeave = () => {
            hide();
            anchor = null;
        };

        const handleFocusIn = (e: FocusEvent) => {
            if (!(e.target instanceof Element) || !e.target.matches(":focus-visible")) return;
            hide();
            anchor = findAnchor(e.target);
            if (anchor) show(anchor.getBoundingClientRect().left);
        };

        const root = document.documentElement;
        const controller = new AbortController();
        const { signal } = controller;
        document.addEventListener("pointerover", handlePointerOver, { signal });
        document.addEventListener("pointermove", handlePointerMove, { signal, passive: true });
        root.addEventListener("pointerleave", handlePointerLeave, { signal });
        document.addEventListener("focusin", handleFocusIn, { signal });
        document.addEventListener("focusout", hide, { signal });
        // also stops it covering a bar being dragged, or staying behind after following a link
        document.addEventListener("pointerdown", hide, { signal });
        document.addEventListener("keydown", hide, { signal });
        document.addEventListener("scroll", hide, { signal, capture: true });

        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, []);

    if (!tooltip) return null;

    return (
        <div
            role="tooltip"
            style={tooltip.position}
            className={`${TOOLTIP_CLASS_NAME} pointer-events-none line-clamp-6 max-w-80 px-3 py-1 leading-5 wrap-anywhere whitespace-pre-line`}
        >
            {tooltip.text}
        </div>
    );
};

export default Tooltip;
