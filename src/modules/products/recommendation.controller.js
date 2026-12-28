import {
    getProductRecommendations,
} from "./recommendation.service.js";

import {
    productError,
} from "./product.validation.js";

const WINDOW_MS = 60 * 1000;

const MAX_BUYER_REQUESTS = 4;

const MAX_TOTAL_REQUESTS = 20;

export const createRecommendationController = (
    db
) => {
    let windowStartedAt = Date.now();

    let totalRequests = 0;

    const buyerRequests = new Map();

    const checkRateLimit = (buyerId) => {
        const now = Date.now();

        if (
            now - windowStartedAt >= WINDOW_MS
        ) {
            windowStartedAt = now;

            totalRequests = 0;

            buyerRequests.clear();
        }

        const count =
            buyerRequests.get(buyerId) || 0;

        if (
            count >= MAX_BUYER_REQUESTS ||
            totalRequests >= MAX_TOTAL_REQUESTS
        ) {
            throw productError(
                429,
                "Too many recommendation requests. Please try again in a minute."
            );
        }

        buyerRequests.set(
            buyerId,
            count + 1
        );

        totalRequests += 1;
    };

    const recommend = async (
        req,
        res,
        next
    ) => {
        try {
            res.set(
                "Cache-Control",
                "no-store"
            );

            checkRateLimit(req.user.id);

            const result =
                await getProductRecommendations(
                    db,
                    req.body
                );

            res.send({
                success: true,

                ...result,
            });
        } catch (error) {
            next(error);
        }
    };

    return {
        recommend,
    };
};