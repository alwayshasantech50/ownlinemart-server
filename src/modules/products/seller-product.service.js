import { ObjectId } from "mongodb";

import {
    PRODUCT_COLLECTION,
    PRODUCT_STATUS,
} from "./product.constants.js";

import {
    productError,
    validateProductDetails,
} from "./product.validation.js";

const editableStatuses = [
    PRODUCT_STATUS.PENDING,
    PRODUCT_STATUS.APPROVED,
    PRODUCT_STATUS.REJECTED,
];

const listingStatuses = [
    ...editableStatuses,
    PRODUCT_STATUS.ARCHIVED,
];

// Only return information required by the dashboard.
const listProjection = {
    _id: 1,
    name: 1,
    categoryName: 1,
    priceInPaisa: 1,
    discountPriceInPaisa: 1,
    effectivePriceInPaisa: 1,
    currency: 1,
    thumbnail: 1,
    totalSales: 1,
    averageRating: 1,
    totalReviews: 1,
    status: 1,
    rejectionReason: 1,
    createdAt: 1,
    updatedAt: 1,
};

const detailProjection = {
    ...listProjection,
    categoryId: 1,
    shortDescription: 1,
    description: 1,
    tags: 1,
    previewImages: 1,
    fileType: 1,
    fileSize: 1,
    submittedAt: 1,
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

export const listSellerProducts = async (
    db,
    sellerId,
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

    const status = query.status ?? "all";

    if (
        status !== "all" &&
        !listingStatuses.includes(status)
    ) {
        throw productError(
            400,
            "Invalid product status filter."
        );
    }

    const search = query.search ?? "";

    if (
        typeof search !== "string" ||
        search.length > 80
    ) {
        throw productError(
            400,
            "Search must contain at most 80 characters."
        );
    }

    const filter = {
        sellerId,

        deletedAt: {
            $exists: false,
        },

        status:
            status === "all"
                ? { $in: listingStatuses }
                : status,
    };

    if (search.trim()) {
        const pattern = new RegExp(
            escapeSearch(search.trim()),
            "i"
        );

        filter.$or = [
            { name: pattern },
            { categoryName: pattern },
            { tags: pattern },
        ];
    }

    const [total, groups] = await Promise.all([
        collection.countDocuments(filter),

        collection.aggregate([
            {
                $match: {
                    sellerId,

                    deletedAt: {
                        $exists: false,
                    },

                    status: {
                        $in: listingStatuses,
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
            createdAt: -1,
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

export const getSellerProduct = async (
    db,
    sellerId,
    id
) => {
    const product = await db
        .collection(PRODUCT_COLLECTION)
        .findOne(
            {
                _id: getProductId(id),

                sellerId,

                deletedAt: {
                    $exists: false,
                },

                status: {
                    $in: listingStatuses,
                },
            },
            {
                projection: detailProjection,
            }
        );

    if (!product) {
        throw productError(
            404,
            "This product was not found in your account."
        );
    }

    return product;
};

const requireCurrentVersion = (
    product,
    value
) => {
    if (
        typeof value !== "string" ||
        value !== product.updatedAt.toISOString()
    ) {
        throw productError(
            409,
            "This product has changed. Reopen its details and try again."
        );
    }
};

export const updateSellerProduct = async (
    db,
    sellerId,
    id,
    body
) => {
    const current = await getSellerProduct(
        db,
        sellerId,
        id
    );

    if (
        !editableStatuses.includes(
            current.status
        )
    ) {
        throw productError(
            409,
            "Archived products cannot be edited."
        );
    }

    requireCurrentVersion(
        current,
        body?.updatedAt
    );

    const values = validateProductDetails(body);

    const category = await db
        .collection("categories")
        .findOne({
            _id: new ObjectId(values.categoryId),
            active: true,
        });

    if (!category) {
        throw productError(
            400,
            "The selected category is no longer available."
        );
    }

    const now = new Date();

    const product = await db
        .collection(PRODUCT_COLLECTION)
        .findOneAndUpdate(
            {
                _id: current._id,
                sellerId,
                status: current.status,
                updatedAt: current.updatedAt,

                deletedAt: {
                    $exists: false,
                },
            },
            {
                $set: {
                    ...values,

                    categoryId: category._id,
                    categoryName: category.name,
                    categorySlug: category.slug,

                    status: PRODUCT_STATUS.PENDING,

                    submittedAt: now,
                    updatedAt: now,
                },

                $unset: {
                    rejectionReason: "",
                    rejectedAt: "",
                    approvedAt: "",
                },
            },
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

    return product;
};

export const archiveSellerProduct = async (
    db,
    sellerId,
    id,
    body
) => {
    const current = await getSellerProduct(
        db,
        sellerId,
        id
    );

    if (
        current.status === PRODUCT_STATUS.ARCHIVED
    ) {
        return current;
    }

    requireCurrentVersion(
        current,
        body?.updatedAt
    );

    const now = new Date();

    const product = await db
        .collection(PRODUCT_COLLECTION)
        .findOneAndUpdate(
            {
                _id: current._id,
                sellerId,
                status: current.status,
                updatedAt: current.updatedAt,

                deletedAt: {
                    $exists: false,
                },
            },
            {
                $set: {
                    status: PRODUCT_STATUS.ARCHIVED,
                    archivedAt: now,
                    updatedAt: now,
                },
            },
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

    return product;
};