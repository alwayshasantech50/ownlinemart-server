import {
    APPLICATION_STATUS,
    SELLER_APPLICATION_COLLECTION,
} from "./seller-application.constants.js";

import {
    USER_ROLES,
    isActiveAccount,
} from "../auth/auth.constants.js";

import {
    findAuthUserById,
} from "../auth/auth.service.js";

import { createApiError } from "../../utils/apiError.js";

export const ensureSellerApplicationIndexes = async (db) => {
    const collection = db.collection(
        SELLER_APPLICATION_COLLECTION
    );

    await collection.createIndex(
        { userId: 1 },
        {
            unique: true,

            name: "unique_seller_applicant",
        }
    );

    await collection.createIndex(
        {
            status: 1,

            submittedAt: -1,

            _id: -1,
        },
        {
            name: "application_status_date",
        }
    );

    await collection.createIndex(
        {
            submittedAt: -1,

            _id: -1,
        },
        {
            name: "application_date",
        }
    );
};

export const serializeApplication = (
    application,
    adminView = false
) => {
    if (!application) {
        return null;
    }

    const result = {
        id: application._id.toString(),

        storeName: application.storeName,

        storeDescription: application.storeDescription,

        assetFocus: application.assetFocus,

        portfolioUrl: application.portfolioUrl || "",

        status: application.status,

        rejectionReason:
            application.rejectionReason || "",

        submittedAt: application.submittedAt,

        reviewedAt: application.reviewedAt || null,
    };

    if (adminView) {
        result.userId = application.userId;

        result.applicantName =
            application.applicantName;

        result.applicantEmail =
            application.applicantEmail;
    }

    return result;
};

export const getOwnApplication = async (db, userId) => {
    const application = await db
        .collection(SELLER_APPLICATION_COLLECTION)
        .findOne({ userId });

    return serializeApplication(application);
};

export const submitSellerApplication = async (
    db,
    userId,
    values
) => {
    const user = await findAuthUserById(
        db,
        userId
    );

    if (
        !isActiveAccount(user) ||
        user.role !== USER_ROLES.BUYER
    ) {
        throw createApiError(
            403,
            "Only active Buyers can submit seller applications."
        );
    }

    const collection = db.collection(
        SELLER_APPLICATION_COLLECTION
    );

    const existing = await collection.findOne({
        userId,
    });

    if (
        existing &&
        existing.status !== APPLICATION_STATUS.REJECTED
    ) {
        throw createApiError(
            409,
            "You already have a pending or approved seller application."
        );
    }

    const now = new Date();

    const application = {
        ...values,

        userId,

        applicantName: user.name,

        applicantEmail: user.email,

        status: APPLICATION_STATUS.PENDING,

        rejectionReason: "",

        reviewedAt: null,

        reviewedBy: null,

        submittedAt: now,

        updatedAt: now,
    };

    if (existing) {
        const updated = await collection.findOneAndUpdate(
            {
                _id: existing._id,

                status: APPLICATION_STATUS.REJECTED,
            },
            {
                $set: application,
            },
            {
                returnDocument: "after",

                includeResultMetadata: false,
            }
        );

        if (!updated) {
            throw createApiError(
                409,
                "Your application status changed. Please refresh."
            );
        }

        return serializeApplication(updated);
    }

    try {
        const result = await collection.insertOne({
            ...application,

            createdAt: now,
        });

        return serializeApplication({
            ...application,

            _id: result.insertedId,
        });
    } catch (error) {
        if (error.code === 11000) {
            throw createApiError(
                409,
                "You already have a seller application."
            );
        }

        throw error;
    }
};