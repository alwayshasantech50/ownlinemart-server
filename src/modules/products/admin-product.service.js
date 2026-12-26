import { ObjectId } from "mongodb";

import {
    PRODUCT_COLLECTION,
    PRODUCT_STATUS,
} from "./product.constants.js";

import {
    productError,
} from "./product.validation.js";

import {
    findAuthUserById,
} from "../auth/auth.service.js";

const managedStatuses = [
    PRODUCT_STATUS.PENDING,
    PRODUCT_STATUS.APPROVED,
    PRODUCT_STATUS.REJECTED,
    PRODUCT_STATUS.ARCHIVED,
];

const listProjection = {
    _id: 1,
    name: 1,
    sellerId: 1,
    sellerName: 1,
    categoryName: 1,
    thumbnail: 1,
    priceInPaisa: 1,
    discountPriceInPaisa: 1,
    effectivePriceInPaisa: 1,
    currency: 1,
    status: 1,
    rejectionReason: 1,
    totalSales: 1,
    averageRating: 1,
    totalReviews: 1,
    createdAt: 1,
    submittedAt: 1,
    updatedAt: 1,
};

const detailProjection = {
    ...listProjection,

    categoryId: 1,
    shortDescription: 1,
    description: 1,
    previewImages: 1,
    tags: 1,
    fileType: 1,
    fileSize: 1,
    approvedAt: 1,
    rejectedAt: 1,
    archivedAt: 1,
    moderatedAt: 1,

    "digitalFile.originalName": 1,
};

const getProductId = (id) => {
    if (
        typeof id !== "string" ||
        !/^[a-fA-F0-9]{24}$/.test(id)
    ) {
        throw productError(
            400,
            "Invalid product ID."
        );
    }

    return new ObjectId(id);
};

const getPageNumber = (value, fallback, max) => {
    if (value === undefined) {
        return fallback;
    }

    if (
        typeof value !== "string" ||
        !/^\d+$/.test(value) ||
        !Number.isSafeInteger(Number(value)) ||
        Number(value) < 1 ||
        Number(value) > max
    ) {
        throw productError(
            400,
            "Invalid pagination value."
        );
    }

    return Number(value);
};

const escapeSearch = (value) =>
    value.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
    );

export const listAdminProducts = async (
    db,
    query
) => {
    const collection = db.collection(
        PRODUCT_COLLECTION
    );

    const page = getPageNumber(
        query.page,
        1,
        10000
    );

    const pageSize = getPageNumber(
        query.pageSize,
        8,
        24
    );

    const search = query.search ?? "";

    const status = query.status ?? "all";

    if (
        typeof search !== "string" ||
        search.length > 80
    ) {
        throw productError(
            400,
            "Search must contain at most 80 characters."
        );
    }

    if (
        status !== "all" &&
        !managedStatuses.includes(status)
    ) {
        throw productError(
            400,
            "Invalid product status."
        );
    }

    const filter = {
        deletedAt: {
            $exists: false,
        },

        status:
            status === "all"
                ? { $in: managedStatuses }
                : status,
    };

    if (search.trim()) {
        const pattern = new RegExp(
            escapeSearch(search.trim()),
            "i"
        );

        filter.$or = [
            { name: pattern },
            { sellerName: pattern },
            { categoryName: pattern },
            { tags: pattern },
        ];
    }

    const [total, groups] = await Promise.all([
        collection.countDocuments(filter),

        collection.aggregate([
            {
                $match: {
                    deletedAt: {
                        $exists: false,
                    },

                    status: {
                        $in: managedStatuses,
                    },
                },
            },

            {
                $group: {
                    _id: "$status",

                    count: {
                        $sum: 1,
                    },
                },
            },
        ]).toArray(),
    ]);

    const summary = {
        total: 0,
        pending: 0,
        approved: 0,
        rejected: 0,
        archived: 0,
    };

    for (const group of groups) {
        summary[group._id] = group.count;

        summary.total += group.count;
    }

    const totalPages = Math.ceil(
        total / pageSize
    );

    const currentPage = Math.min(
        page,
        Math.max(1, totalPages)
    );

    const products = await collection
        .find(filter, {
            projection: listProjection,
        })
        .sort({
            submittedAt: -1,
            _id: -1,
        })
        .skip(
            (currentPage - 1) * pageSize
        )
        .limit(pageSize)
        .toArray();

    return {
        products,
        summary,

        pagination: {
            total,
            page: currentPage,
            totalPages,
            pageSize,
        },
    };
};

export const getAdminProduct = async (
    db,
    id
) => {
    const product = await db
        .collection(PRODUCT_COLLECTION)
        .findOne(
            {
                _id: getProductId(id),

                deletedAt: {
                    $exists: false,
                },

                status: {
                    $in: managedStatuses,
                },
            },
            {
                projection: detailProjection,
            }
        );

    if (!product) {
        throw productError(
            404,
            "Product not found."
        );
    }

    return product;
};

const validateRejectionReason = (reason) => {
    if (
        typeof reason !== "string" ||
        reason.trim().length < 5 ||
        reason.trim().length > 500
    ) {
        throw productError(
            400,
            "Rejection reason must contain 5 to 500 characters."
        );
    }

    return reason.trim();
};

export const moderateProduct = async (
    db,
    adminId,
    id,
    body
) => {
    const {
        action,
        reason,
        updatedAt,
    } = body || {};

    const allowedActions = [
        "approve",
        "reject",
        "archive",
        "delete",
    ];

    if (!allowedActions.includes(action)) {
        throw productError(
            400,
            "Invalid moderation action."
        );
    }

    const current = await getAdminProduct(
        db,
        id
    );

    if (
        typeof updatedAt !== "string" ||
        updatedAt !== current.updatedAt.toISOString()
    ) {
        throw productError(
            409,
            "This product has changed. Reopen it and try again."
        );
    }

    const now = new Date();

    const changes = {
        updatedAt: now,
        moderatedAt: now,
        moderatedBy: adminId,
    };

    let unset = {};

    if (action === "approve") {
        if (
            current.status !==
            PRODUCT_STATUS.PENDING
        ) {
            throw productError(
                409,
                "Only pending products can be approved."
            );
        }

        const seller = await findAuthUserById(
            db,
            current.sellerId
        );

        if (
            !seller ||
            seller.role !== "seller" ||
            seller.accountStatus !== "active"
        ) {
            throw productError(
                409,
                "The product Seller does not have an active seller account."
            );
        }

        const category = await db
            .collection("categories")
            .findOne({
                _id: current.categoryId,
                active: true,
            });

        if (!category) {
            throw productError(
                409,
                "This product category is no longer active."
            );
        }

        changes.status = PRODUCT_STATUS.APPROVED;

        changes.approvedAt = now;

        unset = {
            rejectionReason: "",
            rejectedAt: "",
        };
    }

    if (action === "reject") {
        if (
            current.status !==
            PRODUCT_STATUS.PENDING
        ) {
            throw productError(
                409,
                "Only pending products can be rejected."
            );
        }

        changes.status = PRODUCT_STATUS.REJECTED;

        changes.rejectionReason =
            validateRejectionReason(reason);

        changes.rejectedAt = now;

        unset = {
            approvedAt: "",
        };
    }

    if (action === "archive") {
        if (
            current.status ===
            PRODUCT_STATUS.ARCHIVED
        ) {
            throw productError(
                409,
                "This product is already archived."
            );
        }

        changes.status = PRODUCT_STATUS.ARCHIVED;

        changes.archivedAt = now;
    }

    if (action === "delete") {
        if (
            current.status !==
            PRODUCT_STATUS.ARCHIVED
        ) {
            throw productError(
                409,
                "Archive the product before deleting it."
            );
        }

        changes.deletedAt = now;

        changes.deletedBy = adminId;
    }

    const update = {
        $set: changes,
    };

    if (Object.keys(unset).length > 0) {
        update.$unset = unset;
    }

    const product = await db
        .collection(PRODUCT_COLLECTION)
        .findOneAndUpdate(
            {
                _id: current._id,

                status: current.status,

                updatedAt: current.updatedAt,

                deletedAt: {
                    $exists: false,
                },
            },
            update,
            {
                returnDocument: "after",

                projection: detailProjection,
            }
        );

    if (!product) {
        throw productError(
            409,
            "This product has changed. Please try again."
        );
    }

    return {
        product,

        action,
    };
};