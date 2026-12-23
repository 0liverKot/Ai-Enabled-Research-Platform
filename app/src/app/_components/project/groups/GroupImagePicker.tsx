import { useEffect, useState, type ChangeEvent } from "react";
import { GROUP_IMAGE_TYPES } from "~/app/lib/groupImage";
import { resizeImage } from "~/app/lib/resizeImage";

type GroupImagePickerProps = {
    className?: string;
    image: Blob | null;
    disabled?: boolean;
    onChange: (image: Blob) => void;
};

const GroupImagePicker = ({ className, image, disabled, onChange }: GroupImagePickerProps) => {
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
        <label
            className={`${className ?? ""} text-text-muted hover:border-accent-main has-focus-visible:outline-accent-main flex cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-md border border-dashed p-2 text-center has-focus-visible:outline-2 has-disabled:cursor-not-allowed has-disabled:opacity-60`}
        >
            <input
                type="file"
                accept={GROUP_IMAGE_TYPES.join(",")}
                disabled={disabled}
                onChange={handleChange}
                className="sr-only"
            />
            {previewUrl && <img src={previewUrl} alt="" className="min-h-0 flex-1 rounded-xl object-contain" />}
            <span>{previewUrl ? "Change image" : "Add an image (optional)"}</span>
            {hasError && (
                <span role="alert" className="text-sm text-red-500">
                    {"That image couldn't be opened. Try a PNG, JPEG or WebP."}
                </span>
            )}
        </label>
    );
};

export default GroupImagePicker;
