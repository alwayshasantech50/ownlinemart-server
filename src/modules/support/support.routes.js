import { Router } from "express";

import {
    getSupportReply,
} from "./support.service.js";

const MAX_MESSAGE_LENGTH = 400;

const WINDOW_DURATION = 60 * 1000;

const MAX_REQUESTS_PER_IP = 12;

const MAX_TOTAL_REQUESTS = 120;

export const createSupportRouter = (db) => {
    const router = Router();

    let windowStartedAt = Date.now();

    let totalRequests = 0;

    const requestCounts = new Map();

    router.post(
        "/public/chat",
        async (req, res, next) => {
            res.set("Cache-Control", "no-store");

            const now = Date.now();

            if (
                now - windowStartedAt >=
                WINDOW_DURATION
            ) {
                windowStartedAt = now;

                totalRequests = 0;

                requestCounts.clear();
            }

            const ip =
                req.ip ||
                req.socket.remoteAddress ||
                "unknown";

            const currentCount =
                requestCounts.get(ip) || 0;

            if (
                totalRequests >= MAX_TOTAL_REQUESTS ||
                currentCount >= MAX_REQUESTS_PER_IP
            ) {
                const retryAfter = Math.max(
                    1,
                    Math.ceil(
                        (
                            WINDOW_DURATION -
                            (now - windowStartedAt)
                        ) / 1000
                    )
                );

                res.set(
                    "Retry-After",
                    String(retryAfter)
                );

                return res.status(429).send({
                    success: false,

                    message:
                        "Too many messages. Please try again shortly.",
                });
            }

            totalRequests += 1;

            requestCounts.set(
                ip,
                currentCount + 1
            );

            if (!req.is("application/json")) {
                return res.status(415).send({
                    success: false,

                    message:
                        "JSON content is required.",
                });
            }

            const message = req.body?.message;

            if (
                typeof message !== "string" ||
                !message.trim() ||
                message.length > MAX_MESSAGE_LENGTH
            ) {
                return res.status(400).send({
                    success: false,

                    message:
                        "Enter a message between 1 and 400 characters.",
                });
            }

            try {
                const reply = await getSupportReply(
                    db,
                    message.trim()
                );

                return res.send({
                    success: true,

                    ...reply,
                });

            } catch (error) {
                next(error);
            }
        }
    );

    return router;
};