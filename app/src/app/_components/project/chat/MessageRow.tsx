import type { ReactNode } from "react"
import { formatFullTime, formatMessageTime } from "~/app/lib/time"
import PersonAvatar from "../../ui/PersonAvatar"
import type { ChatMessage } from "./ChatContainer"

type MessageRowProps = {
    message: ChatMessage
    isOwn: boolean
    // shown under the message, such as "Seen"
    status?: ReactNode
}

const MessageRow = ({ message, isOwn, status }: MessageRowProps) => {
    const { author: sender, content: text, createdAt } = message

    return (
        <div className={`flex flex-col gap-1 py-2 ${isOwn ? "items-end" : "items-start"}`}>
            <div className={`mx-12 flex items-baseline gap-2 ${isOwn ? "flex-row-reverse" : "flex-row"}`}>
                <span className="text-sm font-bold">{isOwn ? "You" : sender.name}</span>
                <time
                    dateTime={createdAt.toISOString()}
                    data-tooltip={formatFullTime(createdAt)}
                    className="text-text-muted text-xs whitespace-nowrap"
                >
                    {formatMessageTime(createdAt)}
                </time>
            </div>

            <div className={`flex w-full items-start gap-2 ${isOwn ? "flex-row-reverse" : "flex-row"}`}>
                <PersonAvatar person={sender} className="h-10 w-10 text-sm" />

                <p
                    className={`max-w-[70%] min-w-0 rounded-lg px-3 py-2 whitespace-pre-wrap wrap-anywhere ${
                        isOwn ? "bg-accent-main text-text-inverted" : "border"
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
