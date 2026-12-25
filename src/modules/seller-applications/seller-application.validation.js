import { createApiError } from "../../utils/apiError.js";

import {
    APPLICATION_STATUS,
} from "./seller-application.constants.js";

export const validateSellerApplication = (body) => {
    if (
        !body ||
        typeof body !== "object" ||
        Array.isArray(body)
    ) {
        throw createApiError(
            400,
            "Invalid seller application information."
        );
    }

    const allowedFields = [
        "storeName",
        "storeDescription",
        "assetFocus",
        "portfolioUrl",
    ];

    if (
        Object.keys(body).some(
            (field) => !allowedFields.includes(field)
        )
    ) {
        throw createApiError(
            400,
            "Invalid application fields."
        );
    }

    const {
        storeName,
        storeDescription,
        assetFocus,
        portfolioUrl = "",
    } = body;

    if (
        [storeName, storeDescription, assetFocus, portfolioUrl]
            .some((value) => typeof value !== "string")
    ) {
        throw createApiError(
            400,
            "Please complete the application correctly."
        );
    }

    const application = {
        storeName: storeName.trim(),

        storeDescription: storeDescription.trim(),

        assetFocus: assetFocus.trim(),

        portfolioUrl: portfolioUrl.trim(),
    };

    if (
        application.storeName.length < 3 ||
        application.storeName.length > 60
    ) {
        throw createApiError(
            400,
            "Store name must contain between 3 and 60 characters."
        );
    }

    if (
        application.storeDescription.length < 20 ||
        application.storeDescription.length > 600
    ) {
        throw createApiError(
            400,
            "Store description must contain between 20 and 600 characters."
        );
    }

    if (
        application.assetFocus.length < 3 ||
        application.assetFocus.length > 100
    ) {
        throw createApiError(
            400,
            "Please describe the digital products you intend to sell."
        );
    }

    if (application.portfolioUrl) {
        if (application.portfolioUrl.length > 2048) {
            throw createApiError(
                400,
                "Portfolio URL is too long."
            );
        }

        try {
            const url = new URL(
                application.portfolioUrl
            );

            if (
                url.protocol !== "https:" ||
                url.username ||
                url.password
            ) {
                throw new Error("Invalid URL.");
            }
        } catch {
            throw createApiError(
                400,
                "Please provide a valid HTTPS portfolio URL."
            );
        }
    }

    return application;
};

export const validateApplicationDecision = (body) => {
    if (
        !body ||
        typeof body !== "object" ||
        Array.isArray(body) ||
        Object.keys(body).some(
            (field) =>
                !["decision", "reason"].includes(field)
        )
    ) {
        throw createApiError(
            400,
            "Invalid application decision."
        );
    }

    const {
        decision,
        reason = "",
    } = body;

    if (
        ![
            APPLICATION_STATUS.APPROVED,
            APPLICATION_STATUS.REJECTED,
        ].includes(decision)
    ) {
        throw createApiError(
            400,
            "Invalid application status."
        );
    }

    if (typeof reason !== "string") {
        throw createApiError(
            400,
            "Invalid rejection reason."
        );
    }

    const rejectionReason = reason.trim();

    if (
        decision === APPLICATION_STATUS.REJECTED &&
        (
            rejectionReason.length < 5 ||
            rejectionReason.length > 500
        )
    ) {
        throw createApiError(
            400,
            "Rejection reason must contain between 5 and 500 characters."
        );
    }

    return {
        decision,

        rejectionReason:
            decision === APPLICATION_STATUS.REJECTED
                ? rejectionReason
                : "",
    };
};