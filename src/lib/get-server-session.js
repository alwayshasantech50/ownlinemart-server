import { cookies } from "next/headers";

export const getServerSession = async () => {
    const cookieStore = await cookies();

    const cookieHeader = cookieStore.toString();

    if (!cookieHeader) {
        return null;
    }

    const serverURL = process.env.NEXT_PUBLIC_SERVER_URL
        ?.replace(/\/+$/, "");

    if (!serverURL) {
        throw new Error("Server URL is missing.");
    }

    const response = await fetch(
        `${serverURL}/api/auth/get-session`,
        {
            headers: {
                Cookie: cookieHeader,
            },
            cache: "no-store",
        }
    );

    if (response.status === 401) {
        return null;
    }

    if (!response.ok) {
        throw new Error(
            "Unable to check your authentication session."
        );
    }

    const data = await response.json();

    return data?.user || null;
};