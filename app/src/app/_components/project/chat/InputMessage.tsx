"use client"

import { useLayoutEffect, useRef, useState } from "react"
import type { KeyboardEvent, MouseEvent } from "react"
import { primaryButton } from "../groups/buttonStyles"

type InputMessageProps = {
    onSend?: (message: string) => void
    placeholder?: string
}

const InputMessage = ({ onSend, placeholder = "Message" }: InputMessageProps) => {
    const [message, setMessage] = useState("")
    const textareaRef = useRef<HTMLTextAreaElement>(null)

    // browsers scroll just far enough to show the caret, which can leave a line partly cut off
    const snapToLine = () => {
        const textarea = textareaRef.current
        if (!textarea) return
        const lineHeight = parseFloat(getComputedStyle(textarea).lineHeight)
        textarea.scrollTop = Math.round(textarea.scrollTop / lineHeight) * lineHeight
    }

    useLayoutEffect(snapToLine, [message])

    const send = () => {
        const trimmed = message.trim()
        if (!trimmed) return

        onSend?.(trimmed)
        setMessage("")
        textareaRef.current?.focus()
    }

    const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
        // Enter sends, Shift+Enter adds a new line
        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            send()
        }
    }

    const handlePaddingMouseDown = (e: MouseEvent<HTMLDivElement>) => {
        if (e.target instanceof Element && e.target.closest("textarea, button")) return
        e.preventDefault()
        textareaRef.current?.focus()
    }

    return (
        <div
            onMouseDown={handlePaddingMouseDown}
            className="has-[textarea:focus]:border-accent-main mx-6 mb-6 flex shrink-0 cursor-text items-end rounded-lg border"
        >
            <div className="min-w-0 flex-1 py-3.5 pr-2 pl-4">
                <div className="relative leading-6">
                    {/* an invisible copy of the text sets the height, up to 8 lines */}
                    <div
                        aria-hidden="true"
                        className="invisible max-h-48 overflow-hidden break-words whitespace-pre-wrap"
                    >
                        {/* the zero-width space gives a trailing empty line its height */}
                        {`${message}\u200b`}
                    </div>
                    <textarea
                        ref={textareaRef}
                        rows={1}
                        value={message}
                        placeholder={placeholder}
                        aria-label="Message"
                        onChange={(e) => setMessage(e.target.value)}
                        onKeyDown={handleKeyDown}
                        onSelect={snapToLine}
                        className="scrollbar-none absolute inset-0 h-full w-full resize-none overflow-x-hidden overflow-y-auto bg-transparent focus:outline-none [&::-webkit-scrollbar]:hidden"
                    />
                </div>
            </div>
            <button
                type="button"
                onClick={send}
                disabled={!message.trim()}
                className={`${primaryButton} m-1.5 shrink-0 rounded-md`}
            >
                Send
            </button>
        </div>
    )
}

export default InputMessage
