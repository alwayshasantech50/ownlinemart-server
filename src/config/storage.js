import { createClient } from "@supabase/supabase-js";

let storageClient;

export const getStorageClient = () => {
    if (storageClient) {
        return storageClient;
    }

    const url = process.env.SUPABASE_URL?.trim();

    const secretKey =
        process.env.SUPABASE_SECRET_KEY?.trim();

    if (!url || !secretKey) {
        throw new Error(
            "Supabase Storage configuration is missing."
        );
    }

    if (!url.startsWith("https://")) {
        throw new Error(
            "SUPABASE_URL must be a valid HTTPS URL."
        );
    }

    if (!secretKey.startsWith("sb_secret_")) {
        throw new Error(
            "Please provide a Supabase secret API key."
        );
    }

    storageClient = createClient(url, secretKey, {
        auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false,
        },
    });

    return storageClient;
};