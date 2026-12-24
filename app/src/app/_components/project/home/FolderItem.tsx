"use client"

import { useState } from "react"
import { api } from "~/trpc/react"
import { ChevronIcon, FileIcon, FolderIcon } from "../Icons"

const rowClassName = "flex min-h-9 w-full items-center gap-2 px-1 py-1 text-left"
const noteClassName = "block px-1 py-2 text-sm text-text-muted"

type FolderItemProps = {
    id: string
    name: string
}

const FolderItem = ({ id, name }: FolderItemProps) => {
    const [expanded, setExpanded] = useState(false)

    return (
        <li>
            <button
                type="button"
                aria-expanded={expanded}
                className={`${rowClassName} hover:bg-primary-tertiary/60 focus-visible:outline-accent-main font-medium focus-visible:outline-2`}
                onClick={() => setExpanded((isExpanded) => !isExpanded)}
            >
                <ChevronIcon className={`h-3.5 w-3.5 transition-transform motion-reduce:transition-none ${expanded ? "rotate-90" : ""}`} />
                <FolderIcon className={`h-5 w-5 text-accent-main ${expanded ? "fill-accent-main" : ""}`} />
                <span className="min-w-0 flex-1 truncate" data-tooltip={name}>{name}</span>
            </button>

            {expanded && <FolderContents folderId={id} />}
        </li>
    )
}

const FolderContents = ({ folderId }: { folderId: string }) => {
    const folder = api.folder.get.useQuery({ folderId })
    const files = api.file.list.useInfiniteQuery(
        { folderId },
        { getNextPageParam: (page) => page.nextCursor },
    )

    const folderItems = folder.data?.folders ?? []
    const fileItems = files.data?.pages.flatMap((page) => page.items) ?? []

    const isPending = folder.isPending || files.isPending
    const isError = folder.isError || files.isError
    const isEmpty = !isPending && !isError && folderItems.length === 0 && fileItems.length === 0

    return (
        <ul className="border-accent-main/40 ml-2.5 border-l pl-3">
            {folderItems.map((child) => (
                <FolderItem key={child.id} id={child.id} name={child.name} />
            ))}

            {fileItems.map((file) => (
                <li key={file.id} className={`${rowClassName} text-sm`}>
                    <FileIcon className="h-4.5 w-4.5 text-text-muted" />
                    <span className="min-w-0 truncate" data-tooltip={file.name}>{file.name}</span>
                </li>
            ))}

            {files.hasNextPage && (
                <li>
                    <button
                        type="button"
                        className={`${noteClassName} underline underline-offset-4 hover:bg-primary-tertiary/60`}
                        disabled={files.isFetchingNextPage}
                        onClick={() => void files.fetchNextPage()}
                    >
                        {files.isFetchingNextPage ? "Loading" : "Show more"}
                    </button>
                </li>
            )}

            {isPending && !isError && <li className={noteClassName}>Loading</li>}
            {isError && <li className={noteClassName}>{"Couldn't load this folder"}</li>}
            {isEmpty && <li className={noteClassName}>Empty</li>}
        </ul>
    )
}

export default FolderItem
