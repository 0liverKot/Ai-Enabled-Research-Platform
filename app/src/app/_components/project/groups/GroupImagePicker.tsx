import { useEffect, useState, type ChangeEvent } from "react";
import { GROUP_IMAGE_TYPES } from "~/app/lib/groupImage";
import { resizeImage } from "~/app/lib/resizeImage";
import { PlusIcon } from "../Icons";

type GroupImagePickerProps = {
    image: Blob | null;
    onChange: (image: Blob) => void;
};

const GroupImagePicker = ({ image, onChange }: GroupImagePickerProps) => {
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [hasError, setHasError] = useState(false);

    useEffect(() => {
        if (!image) return;
        const url = URL.createObjectURL(image);
        setPreviewUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [image]);

    const handleChange = async (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = ""; // lets the same file be picked again
        if (!file) return;
        try {
            onChange(await resizeImage(file));
            setHasError(false);
        } catch {
            setHasError(true);
        }
    };

    return (
        <div className="w-28 shrink-0">
            <span aria-hidden="true" className="mb-1 block">Image</span>
            <label
                className={`text-text-muted hover:border-accent-main hover:text-text-accent has-focus-visible:outline-accent-main relative flex h-28 w-28 cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-xl text-sm transition-colors has-focus-visible:outline-2 has-disabled:cursor-not-allowed has-disabled:opacity-60 ${
                    previewUrl ? "" : "border-2 border-dashed"
                }`}
            >
                <input
                    type="file"
                    aria-label="Group image (optional)"
                    accept={GROUP_IMAGE_TYPES.join(",")}
                    onChange={handleChange}
                    className="sr-only"
                />
                {previewUrl ? (
                    <>
                        <img src={previewUrl} alt="" className="h-full w-full object-cover" />
                        <span aria-hidden="true" className="bg-ink/75 text-text-inverted absolute inset-x-0 bottom-0 py-1 text-center text-xs">
                            Change
                        </span>
                    </>
                ) : (
                    <>
                        <PlusIcon />
                        <span aria-hidden="true">Optional</span>
                    </>
                )}
            </label>
            {hasError && (
                <p role="alert" className="mt-1 text-xs text-red-700">
                    {"Couldn't open that. Try a PNG, JPEG or WebP."}
                </p>
            )}
        </div>
    );
};

export default GroupImagePicker;
