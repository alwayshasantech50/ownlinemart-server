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

const productProjection = {
    _id: 1,
    name: 1,
    shortDescription: 1,
    sellerId: 1,
    sellerName: 1,
    categoryName: 1,
    categorySlug: 1,
    thumbnail: 1,
    priceInPaisa: 1,
    discountPriceInPaisa: 1,
    effectivePriceInPaisa: 1,
    currency: 1,
    averageRating: 1,
    totalReviews: 1,
    totalSales: 1,
    fileType: 1,
    fileSize: 1,
    createdAt: 1,
};

export const getPublicCreator = async (
    db,
    sellerId,
    query
) => {
    if (
        typeof sellerId !== "string" ||
        !/^[a-zA-Z0-9_-]{1,128}$/.test(sellerId)
    ) {
        throw productError(
            400,
            "Invalid creator ID."
        );
    }

    const seller = await findAuthUserById(
        db,
        sellerId
    );

    if (
        !seller ||
        seller.role !== "seller" ||
        seller.accountStatus !== "active"
    ) {
        throw productError(
            404,
            "This creator is not available."
        );
    }

    const page = Number(query.page ?? 1);

    const pageSize = 9;

    if (
        !Number.isSafeInteger(page) ||
        page < 1 ||
        page > 10000
    ) {
        throw productError(
            400,
            "Invalid page number."
        );
    }

    const activeCategories = await db
        .collection("categories")
        .find(
            { active: true },
            { projection: { _id: 1 } }
        )
        .toArray();

    const collection = db.collection(
        PRODUCT_COLLECTION
    );

    const filter = {
        sellerId,

        status: PRODUCT_STATUS.APPROVED,

        deletedAt: {
            $exists: false,
        },

        categoryId: {
            $in: activeCategories.map(
                (category) => category._id
            ),
        },
    };

    const total = await collection.countDocuments(
        filter
    );

    const totalPages = Math.ceil(
        total / pageSize
    );

    const currentPage = Math.min(
        page,
        Math.max(1, totalPages)
    );

    const products = await collection
        .find(filter, {
            projection: productProjection,
        })
        .sort({
            createdAt: -1,
            _id: -1,
        })
        .skip((currentPage - 1) * pageSize)
        .limit(pageSize)
        .toArray();

    return {
        creator: {
            id: sellerId,
            name: seller.name,
            image: seller.image || null,
            bio: seller.bio || "",
            joinedAt: seller.createdAt,
            totalProducts: total,
        },

        products,

        pagination: {
            total,
            page: currentPage,
            pageSize,
            totalPages,
        },
    };
};