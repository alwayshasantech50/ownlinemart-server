import { createApiError } from "../../utils/apiError.js";

export const createHealthService = (db) => {
    const getHealth = async () => {
        if (!db) {
            return {
                success: true,
                message: "OwnlineMart API is healthy",
                database: "not-configured",
            };
        }

        try {
            await db.command({
                ping: 1,
            });
        } catch {
            throw createApiError(
                503,
                "Database is temporarily unavailable."
            );
        }

        return {
            success: true,
            message: "OwnlineMart API is healthy",
            database: "connected",
        };
    };

    return {
        getHealth,
    };
};