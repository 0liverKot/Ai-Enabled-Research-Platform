import type { ReactNode } from "react"
import PersonAvatar from "../../ui/PersonAvatar"
import type { ChatMessage } from "./ChatContainer"

type MessageRowProps = {
    message: ChatMessage
    isOwn: boolean
    // shown under the message, such as "Seen"
    status?: ReactNode
}

const MessageRow = ({ message, isOwn, status }: MessageRowProps) => {
    const { author: sender, content: text } = message

    return (
        <div className={`flex flex-col gap-1 p-2 ${isOwn ? "items-end" : "items-start"}`}>
            <span className="text-text-muted mx-12 text-sm">{isOwn ? "You" : sender.name}</span>

            <div className={`flex w-full items-center gap-2 ${isOwn ? "flex-row-reverse" : "flex-row"}`}>
                <PersonAvatar person={sender} className="h-10 w-10 text-sm" />

                <p
                    className={`max-w-[70%] min-w-0 rounded-lg px-3 py-2 whitespace-pre-wrap wrap-anywhere ${
                        isOwn ? "bg-accent-main text-text-inverted" : "bg-primary-tertiary"
                    }`}
                >
                    {text}
                </p>
            </div>

            {status && (
                <div className="text-text-muted mx-12 text-xs">{status}</div>
            )}
        </div>
    )
}

export default MessageRow
