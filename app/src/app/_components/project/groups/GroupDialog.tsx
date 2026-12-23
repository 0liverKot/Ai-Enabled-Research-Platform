"use client";

import { useEffect, useRef } from "react";
import { CloseIcon } from "../Icons";

type GroupDialogProps = {
    title: string;
    onClose: () => void;
    children: React.ReactNode;
};

const GroupDialog = ({ title, onClose, children }: GroupDialogProps) => {
    const ref = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        const dialog = ref.current;
        dialog?.showModal();
        return () => dialog?.close();
    }, []);

    return (
        <dialog
            ref={ref}
            aria-labelledby="group-dialog-title"
            onCancel={(e) => {
                e.preventDefault();
                onClose();
            }}
            // the panel fills the dialog, so only backdrop clicks target the dialog itself
            onMouseDown={(e) => e.target === e.currentTarget && onClose()}
            className="font-gauge text-text-main bg-primary-main backdrop:bg-ink/70 m-auto w-[min(42rem,calc(100vw-2rem))] max-w-none overflow-visible [&_*]:rounded-none"
        >
            <div>
                <header className="bg-plate text-text-inverted">
                    <div className="flex items-center justify-between gap-4 py-4 pr-4 pl-6">
                        <h2 id="group-dialog-title" className="text-2xl font-extrabold tracking-tight font-stretch-125%">
                            {title}
                        </h2>
                        <button
                            type="button"
                            aria-label="Close"
                            onClick={onClose}
                            className="hover:bg-plate-elapsed focus-visible:outline-signal flex h-10 w-10 items-center justify-center focus-visible:outline-2"
                        >
                            <CloseIcon />
                        </button>
                    </div>
                    <div aria-hidden="true" className="ruler-x text-plate-muted h-2 [--ruler-step:12px]" />
                </header>
                <div className="p-6">{children}</div>
            </div>
        </dialog>
    );
};

export default GroupDialog;
