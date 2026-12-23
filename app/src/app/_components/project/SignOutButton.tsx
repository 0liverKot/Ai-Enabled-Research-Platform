"use client";

import { useRouter } from "next/navigation";
import { authClient } from "~/server/better-auth/client";
import { SignOutIcon } from "./Icons";

const SignOutButton = () => {
    const router = useRouter();

    const signOut = async () => {
        await authClient.signOut();
        router.push("/auth/sign-in");
        router.refresh();
    };

    return (
        <button
            type="button"
            onClick={signOut}
            className="text-plate-muted hover:bg-ink-raised hover:text-text-inverted focus-visible:outline-signal flex h-8 w-full items-center justify-center gap-1.5 text-xs font-stretch-90% transition-colors focus-visible:outline-2"
        >
            <SignOutIcon className="h-4 w-4" />
            Sign out
        </button>
    );
};

export default SignOutButton;
