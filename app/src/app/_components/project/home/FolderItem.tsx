"use client"

import { useState } from "react"
import { api } from "~/trpc/react"

const rowClassName = "flex w-full items-center gap-2 rounded-md px-2 py-1 text-left"
const noteClassName = "block px-2 py-1 text-sm text-text-muted"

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
                className={`${rowClassName} hover:bg-primary-tertiary`}
                onClick={() => setExpanded((isExpanded) => !isExpanded)}
            >
                <img className="h-6 w-6 shrink-0 object-contain" src="/images/individual_folder.png" alt="" />
                <span className="min-w-0 flex-1 truncate" title={name}>{name}</span>
                <span aria-hidden="true">{expanded ? "−" : "+"}</span>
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
        <ul className="ml-5 border-l pl-2">
            {folderItems.map((child) => (
                <FolderItem key={child.id} id={child.id} name={child.name} />
            ))}

            {fileItems.map((file) => (
                <li key={file.id} className={rowClassName}>
                    <img className="h-6 w-6 shrink-0 object-contain" src="/images/document.png" alt="" />
                    <span className="min-w-0 truncate" title={file.name}>{file.name}</span>
                </li>
            ))}

            {files.hasNextPage && (
                <li>
                    <button
                        type="button"
                        className={`${noteClassName} rounded-md hover:bg-primary-tertiary`}
                        disabled={files.isFetchingNextPage}
                        onClick={() => void files.fetchNextPage()}
                    >
                        {files.isFetchingNextPage ? "Loading..." : "Show more"}
                    </button>
                </li>
            )}

            {isPending && !isError && <li className={noteClassName}>Loading...</li>}
            {isError && <li className={noteClassName}>{"Couldn't load this folder"}</li>}
            {isEmpty && <li className={noteClassName}>Empty</li>}
        </ul>
    )
}

export default FolderItem
