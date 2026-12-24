"use client"

import { useEffect, useRef, useState, type CSSProperties } from "react"
import { formatSeenBy } from "~/app/lib/seen"

const OPEN_DELAY_MS = 100
const MAX_LIST_HEIGHT_PX = 240
const ROW_HEIGHT_PX = 28
const LIST_PADDING_PX = 16

type SeenByProps = {
    names: string[]
}

const SeenBy = ({ names }: SeenByProps) => {
    const buttonRef = useRef<HTMLButtonElement>(null)
    const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined)
    // null while closed
    const [position, setPosition] = useState<CSSProperties | null>(null)
    const isOpen = position !== null

    const open = () => {
        const rect = buttonRef.current?.getBoundingClientRect()
        if (!rect) return

        const wanted = Math.min(names.length * ROW_HEIGHT_PX + LIST_PADDING_PX, MAX_LIST_HEIGHT_PX)
        const spaceBelow = window.innerHeight - rect.bottom
        const opensDown = spaceBelow >= wanted || spaceBelow >= rect.top
        setPosition({
            right: document.documentElement.clientWidth - rect.right,
            maxHeight: Math.min(MAX_LIST_HEIGHT_PX, opensDown ? spaceBelow : rect.top),
            ...(opensDown ? { top: rect.bottom } : { bottom: window.innerHeight - rect.top }),
        })
    }

    const openSoon = () => {
        clearTimeout(timerRef.current)
        timerRef.current = setTimeout(open, OPEN_DELAY_MS)
    }

    const close = () => {
        clearTimeout(timerRef.current)
        setPosition(null)
    }

    useEffect(() => () => clearTimeout(timerRef.current), [])

    // the list doesn't move with the page, so scrolling anything but the list itself closes it
    useEffect(() => {
        if (!isOpen) return
        const handleScroll = (e: Event) => {
            if (!(e.target instanceof Element && e.target.matches("[data-seen-list]"))) setPosition(null)
        }
        window.addEventListener("scroll", handleScroll, true)
        window.addEventListener("resize", close)
        return () => {
            window.removeEventListener("scroll", handleScroll, true)
            window.removeEventListener("resize", close)
        }
    }, [isOpen])

    return (
        <div onMouseEnter={openSoon} onMouseLeave={close}>
            {/* a button, so the list also opens by tapping or with the keyboard */}
            <button
                ref={buttonRef}
                type="button"
                aria-expanded={isOpen}
                onClick={open}
                onFocus={open}
                onBlur={close}
                onKeyDown={(e) => e.key === "Escape" && close()}
                className="hover:text-text-main cursor-default text-right"
            >
                {formatSeenBy(names)}
            </button>

            {/* fixed, so the scrolling message list doesn't cut it off */}
            {position && (
                <ul
                    data-seen-list
                    aria-label="Seen by"
                    style={position}
                    className="bg-primary-main text-text-main fixed z-50 max-w-64 min-w-36 overflow-y-auto rounded-md border py-2 text-sm shadow-lg"
                >
                    {names.map((name, index) => (
                        <li key={index} className="truncate px-3 py-1 leading-5">
                            {name}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    )
}

export default SeenBy
