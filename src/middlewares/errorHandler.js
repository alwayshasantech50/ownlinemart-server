import { createApiError } from "../utils/apiError.js";

export const notFound = (_req, _res, next) => {
    next(
        createApiError(
            404,
            "API endpoint not found."
        )
    );
};

export const errorHandler = (error, _req, res, next) => {
    if (res.headersSent) {
        return next(error);
    }

    const status = error.statusCode || error.status;

    const statusCode =
        Number.isInteger(status) &&
            status >= 400 &&
            status <= 599
            ? status
            : 500;

    let message = "Something went wrong. Please try again.";

    if (error.isOperational) {
        message = error.message;
    } else if (statusCode === 400) {
        message = "Invalid request.";
    } else if (statusCode === 413) {
        message = "Request body is too large.";
    }

    if (statusCode >= 500) {
        console.error("API error:", {
            name: error.name,
            code: error.code,
            statusCode,
        });
    }

    res.set("Cache-Control", "no-store");

    return res.status(statusCode).json({
        success: false,
        message,
    });
};