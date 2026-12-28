import { ObjectId } from "mongodb";

import {
    PRODUCT_COLLECTION,
    PRODUCT_STATUS,
    MAX_PRODUCT_PRICE,
} from "./product.constants.js";

import {
    productError,
} from "./product.validation.js";

import {
    findAuthUserById,
} from "../auth/auth.service.js";

export const publicProjection = {
    _id: 1,
    name: 1,
    shortDescription: 1,
    categoryName: 1,
    categorySlug: 1,
    sellerId: 1,
    sellerName: 1,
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

const sortOptions = {
    recent: {
        createdAt: -1,
        _id: -1,
    },

    "price-asc": {
        effectivePriceInPaisa: 1,
        _id: 1,
    },

    "price-desc": {
        effectivePriceInPaisa: -1,
        _id: -1,
    },

    popular: {
        totalSales: -1,
        _id: -1,
    },
};

const fileTypes = [
    "ZIP",
    "PDF",
    "JPG",
    "PNG",
    "WEBP",
];

const escapeSearch = (value) =>
    value.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
    );

const getPageNumber = (
    value,
    fallback,
    max
) => {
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

const getPriceInPaisa = (value) => {
    if (value === undefined || value === "") {
        return null;
    }

    if (
        typeof value !== "string" ||
        !/^\d+(\.\d{1,2})?$/.test(value) ||
        Number(value) > MAX_PRODUCT_PRICE
    ) {
        throw productError(
            400,
            "Invalid price range."
        );
    }

    return Math.round(Number(value) * 100);
};

export const getActiveCategories = async (db) => {
    return db
        .collection("categories")
        .find(
            { active: true },
            {
                projection: {
                    _id: 1,
                    name: 1,
                    slug: 1,
                    description: 1,
                },
            }
        )
        .sort({ name: 1 })
        .toArray();
};

const getPublicProductBaseFilter = (
    categories
) => ({
    status: PRODUCT_STATUS.APPROVED,

    deletedAt: {
        $exists: false,
    },

    categoryId: {
        $in: categories.map(
            (item) => item._id
        ),
    },
});

const getActivePublicSeller = async (
    db,
    sellerId
) => {
    if (
        typeof sellerId !== "string" ||
        !sellerId
    ) {
        return null;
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
        return null;
    }

    return {
        id: sellerId,

        name: seller.name,

        image: seller.image || null,
    };
};

export const getPublicMarketplaceScope = async (
    db,
    categories
) => {
    const baseFilter =
        getPublicProductBaseFilter(categories);

    const sellerIds = await db
        .collection(PRODUCT_COLLECTION)
        .distinct(
            "sellerId",
            baseFilter
        );

    const sellers = [];

    // Check seller accounts in small batches.
    // Do not return private account information.
    for (
        let index = 0;
        index < sellerIds.length;
        index += 20
    ) {
        const batch = sellerIds.slice(
            index,
            index + 20
        );

        const results = await Promise.all(
            batch.map((sellerId) =>
                getActivePublicSeller(
                    db,
                    sellerId
                )
            )
        );

        sellers.push(
            ...results.filter(Boolean)
        );
    }

    return {
        filter: {
            ...baseFilter,

            sellerId: {
                $in: sellers.map(
                    (seller) => seller.id
                ),
            },
        },

        sellers,
    };
};

export const listPublicProducts = async (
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
        9,
        24
    );

    const search = query.search ?? "";

    const category = query.category ?? "";

    const fileType = query.fileType ?? "";

    const sort = query.sort ?? "recent";

    const rating = query.rating ?? "";

    if (
        typeof search !== "string" ||
        search.length > 100
    ) {
        throw productError(
            400,
            "Search must contain at most 100 characters."
        );
    }

    if (
        typeof category !== "string" ||
        category.length > 100
    ) {
        throw productError(
            400,
            "Invalid category."
        );
    }

    if (
        typeof sort !== "string" ||
        !Object.hasOwn(sortOptions, sort)
    ) {
        throw productError(
            400,
            "Invalid sorting option."
        );
    }

    if (
        typeof fileType !== "string" ||
        (
            fileType !== "" &&
            !fileTypes.includes(fileType)
        )
    ) {
        throw productError(
            400,
            "Invalid file type."
        );
    }

    if (
        typeof rating !== "string" ||
        (
            rating !== "" &&
            (
                !/^\d(\.\d)?$/.test(rating) ||
                Number(rating) > 5
            )
        )
    ) {
        throw productError(
            400,
            "Invalid minimum rating."
        );
    }

    const minimumPrice = getPriceInPaisa(
        query.minPrice
    );

    const maximumPrice = getPriceInPaisa(
        query.maxPrice
    );

    if (
        minimumPrice !== null ||
        maximumPrice !== null
    ) {
        if (
            minimumPrice !== null &&
            maximumPrice !== null &&
            minimumPrice > maximumPrice
        ) {
            throw productError(
                400,
                "Minimum price cannot exceed maximum price."
            );
        }
    }

    const categories =
        await getActiveCategories(db);

    const matchingCategories = category
        ? categories.filter(
            (item) =>
                item.slug === category ||
                item._id.toString() === category
        )
        : categories;

    const { filter } =
        await getPublicMarketplaceScope(
            db,
            matchingCategories
        );

    if (search.trim()) {
        const pattern = new RegExp(
            escapeSearch(search.trim()),
            "i"
        );

        filter.$or = [
            { name: pattern },
            { shortDescription: pattern },
            { description: pattern },
            { sellerName: pattern },
            { categoryName: pattern },
            { tags: pattern },
            { fileType: pattern },
        ];
    }

    if (
        minimumPrice !== null ||
        maximumPrice !== null
    ) {
        filter.effectivePriceInPaisa = {};

        if (minimumPrice !== null) {
            filter.effectivePriceInPaisa.$gte =
                minimumPrice;
        }

        if (maximumPrice !== null) {
            filter.effectivePriceInPaisa.$lte =
                maximumPrice;
        }
    }

    if (rating !== "") {
        filter.averageRating = {
            $gte: Number(rating),
        };
    }

    if (fileType) {
        filter.fileType = fileType;
    }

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
            projection: publicProjection,
        })
        .sort(sortOptions[sort])
        .skip(
            (currentPage - 1) * pageSize
        )
        .limit(pageSize)
        .toArray();

    return {
        products,

        categories,

        pagination: {
            total,
            page: currentPage,
            totalPages,
            pageSize,
        },
    };
};

export const getPublicProduct = async (
    db,
    id
) => {
    if (
        typeof id !== "string" ||
        !/^[a-fA-F0-9]{24}$/.test(id)
    ) {
        throw productError(
            400,
            "Invalid product ID."
        );
    }

    const categories =
        await getActiveCategories(db);

    const product = await db
        .collection(PRODUCT_COLLECTION)
        .findOne(
            {
                ...getPublicProductBaseFilter(
                    categories
                ),

                _id: new ObjectId(id),
            },
            {
                projection: {
                    ...publicProjection,

                    description: 1,

                    previewImages: 1,

                    tags: 1,

                    updatedAt: 1,
                },
            }
        );

    if (!product) {
        throw productError(
            404,
            "Product not found or unavailable."
        );
    }

    const seller = await getActivePublicSeller(
        db,
        product.sellerId
    );

    if (!seller) {
        throw productError(
            404,
            "Product not found or unavailable."
        );
    }

    return product;
};