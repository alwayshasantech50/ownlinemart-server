import { ObjectId } from "mongodb";

import {
    APPLICATION_STATUS,
    SELLER_APPLICATION_COLLECTION,
} from "./seller-application.constants.js";

import {
    serializeApplication,
} from "./seller-application.service.js";

import {
    USER_ROLES,
    ACCOUNT_STATUS,
    isActiveAccount,
} from "../auth/auth.constants.js";

import {
    findAuthUserById,
} from "../auth/auth.service.js";

import { createApiError } from "../../utils/apiError.js";

export const listSellerApplications = async (
    db,
    query
) => {
    const {
        status = "all",
        search = "",
        page = "1",
    } = query;

    if (
        typeof status !== "string" ||
        typeof search !== "string" ||
        typeof page !== "string"
    ) {
        throw createApiError(
            400,
            "Invalid application filters."
        );
    }

    if (
        ![
            "all",
            ...Object.values(APPLICATION_STATUS),
        ].includes(status)
    ) {
        throw createApiError(
            400,
            "Invalid application status filter."
        );
    }

    if (search.trim().length > 80) {
        throw createApiError(
            400,
            "Search cannot exceed 80 characters."
        );
    }

    if (
        !/^[1-9]\d*$/.test(page) ||
        Number(page) > 10000
    ) {
        throw createApiError(
            400,
            "Invalid page number."
        );
    }

    const filter = {};

    if (status !== "all") {
        filter.status = status;
    }

    if (search.trim()) {
        const keyword = search
            .trim()
            .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

        filter.$or = [
            {
                storeName: {
                    $regex: keyword,
                    $options: "i",
                },
            },
            {
                applicantName: {
                    $regex: keyword,
                    $options: "i",
                },
            },
            {
                applicantEmail: {
                    $regex: keyword,
                    $options: "i",
                },
            },
        ];
    }

    const collection = db.collection(
        SELLER_APPLICATION_COLLECTION
    );

    const pageSize = 10;

    const total = await collection.countDocuments(
        filter
    );

    const totalPages = Math.max(
        1,
        Math.ceil(total / pageSize)
    );

    const currentPage = Math.min(
        Number(page),
        totalPages
    );

    const applications = await collection
        .find(filter)
        .sort({
            submittedAt: -1,
            _id: -1,
        })
        .skip((currentPage - 1) * pageSize)
        .limit(pageSize)
        .toArray();

    return {
        applications: applications.map(
            (application) =>
                serializeApplication(application, true)
        ),

        pagination: {
            total,

            page: currentPage,

            totalPages,

            pageSize,
        },
    };
};

export const reviewSellerApplication = async (
    db,
    client,
    adminId,
    applicationId,
    values
) => {
    if (
        typeof applicationId !== "string" ||
        !/^[a-fA-F0-9]{24}$/.test(applicationId)
    ) {
        throw createApiError(
            400,
            "Invalid application ID."
        );
    }

    const session = client.startSession();

    try {
        return await session.withTransaction(
            async () => {
                const admin = await findAuthUserById(
                    db,
                    adminId,
                    session
                );

                if (
                    !isActiveAccount(admin) ||
                    admin.role !== USER_ROLES.ADMIN
                ) {
                    throw createApiError(
                        403,
                        "Administrator access is required."
                    );
                }

                const collection = db.collection(
                    SELLER_APPLICATION_COLLECTION
                );

                const _id = new ObjectId(
                    applicationId
                );

                const application = await collection.findOne(
                    { _id },
                    { session }
                );

                if (!application) {
                    throw createApiError(
                        404,
                        "Seller application was not found."
                    );
                }

                if (
                    application.status !==
                    APPLICATION_STATUS.PENDING
                ) {
                    throw createApiError(
                        409,
                        "This application has already been reviewed."
                    );
                }

                const now = new Date();

                if (
                    values.decision ===
                    APPLICATION_STATUS.APPROVED
                ) {
                    const applicant = await findAuthUserById(
                        db,

                        application.userId,

                        session
                    );

                    if (
                        !isActiveAccount(applicant) ||
                        applicant.role !== USER_ROLES.BUYER
                    ) {
                        throw createApiError(
                            409,
                            "Only an active Buyer can be approved as a Seller."
                        );
                    }

                    const roleUpdate = await db
                        .collection("user")
                        .updateOne(
                            {
                                _id: applicant._id,

                                role: USER_ROLES.BUYER,

                                accountStatus:
                                    ACCOUNT_STATUS.ACTIVE,
                            },
                            {
                                $set: {
                                    role: USER_ROLES.SELLER,

                                    updatedAt: now,
                                },
                            },
                            { session }
                        );

                    if (roleUpdate.modifiedCount !== 1) {
                        throw createApiError(
                            409,
                            "The applicant's account changed during review."
                        );
                    }
                }

                const updated = await collection.findOneAndUpdate(
                    {
                        _id,

                        status:
                            APPLICATION_STATUS.PENDING,
                    },
                    {
                        $set: {
                            status: values.decision,

                            rejectionReason:
                                values.rejectionReason,

                            reviewedBy: adminId,

                            reviewedAt: now,

                            updatedAt: now,
                        },
                    },
                    {
                        session,

                        returnDocument: "after",

                        includeResultMetadata: false,
                    }
                );

                if (!updated) {
                    throw createApiError(
                        409,
                        "The application changed during review."
                    );
                }

                return serializeApplication(
                    updated,
                    true
                );
            }
        );
    } finally {
        await session.endSession();
    }
};