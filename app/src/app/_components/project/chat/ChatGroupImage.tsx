"use client";

import { useRouter } from "next/navigation";
import { useState, type ChangeEvent } from "react";
import { getGroupImageUrl, GROUP_IMAGE_TYPES } from "~/app/lib/groupImage";
import { resizeImage } from "~/app/lib/resizeImage";
import { useGroupImageUpload } from "../groups/useGroupImageUpload";

type ChatGroupImageProps = {
    group: { id: string; imageKey: string | null; isAdmin: boolean };
};

const ChatGroupImage = ({ group }: ChatGroupImageProps) => {
    const router = useRouter();
    const uploadImage = useGroupImageUpload();
    const [isUploading, setIsUploading] = useState(false);
    const [hasError, setHasError] = useState(false);

    const handleChange = async (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = ""; // lets the same file be picked again
        if (!file) return;

        setIsUploading(true);
        setHasError(false);
        try {
            await uploadImage(group.id, await resizeImage(file));
            router.refresh();
        } catch {
            setHasError(true);
        } finally {
            setIsUploading(false);
        }
    };

    const image = (
        <img
            src={getGroupImageUrl(group) ?? "/images/group-chat.png"}
            alt=""
            className={`h-12 w-12 rounded-xl ${group.imageKey ? "object-cover" : "bg-primary-tertiary object-contain p-2"}`}
        />
    );
    if (!group.isAdmin) return image;

    return (
        <div>
            <label
                data-tooltip="Change group image"
                className="group has-focus-visible:outline-accent-main relative block h-12 w-12 cursor-pointer overflow-hidden rounded-xl has-focus-visible:outline-2 has-disabled:cursor-wait"
            >
                <input
                    type="file"
                    aria-label="Change group image"
                    accept={GROUP_IMAGE_TYPES.join(",")}
                    disabled={isUploading}
                    onChange={handleChange}
                    className="sr-only"
                />
                {image}
                <span
                    aria-hidden="true"
                    className={`bg-ink/75 text-text-inverted absolute inset-0 flex items-center justify-center text-xs transition-opacity group-hover:opacity-100 group-has-focus-visible:opacity-100 ${
                        isUploading ? "" : "opacity-0"
                    }`}
                >
                    {isUploading ? "Saving" : "Change"}
                </span>
            </label>
            {hasError && (
                <p role="alert" className="mt-1 text-sm text-red-500">
                    {"Couldn't update the image."}
                </p>
            )}
        </div>
    );
};

export default ChatGroupImage;
