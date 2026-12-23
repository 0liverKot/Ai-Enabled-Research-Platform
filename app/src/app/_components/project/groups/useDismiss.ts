import { useEffect, type RefObject } from "react";

// closes a popup on an outside click or Escape
export const useDismiss = (ref: RefObject<HTMLElement | null>, onClose: () => void, enabled = true) => {
    useEffect(() => {
        if (!enabled) return;

        const handleClick = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) onClose();
        };
        const handleKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose();
        };
        document.addEventListener("mousedown", handleClick);
        document.addEventListener("keydown", handleKey);
        return () => {
            document.removeEventListener("mousedown", handleClick);
            document.removeEventListener("keydown", handleKey);
        };
    }, [ref, onClose, enabled]);
};
