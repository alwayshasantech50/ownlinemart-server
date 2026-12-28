import {
    PRODUCT_COLLECTION,
    PRODUCT_CURRENCY,
} from "./product.constants.js";

import {
    productError,
} from "./product.validation.js";

import {
    publicProjection,
    getActiveCategories,
    getPublicMarketplaceScope,
} from "./public-product.service.js";

import {
    rankProductsWithGemini,
} from "./gemini-recommendation.service.js";

const MAX_CANDIDATES = 24;

const MAX_RECOMMENDATIONS = 6;

const projectCategories = {
    website: [
        "website-templates",
        "ui-kits",
        "source-code",
    ],

    ui: [
        "ui-kits",
        "graphics-illustrations",
    ],

    code: [
        "source-code",
        "website-templates",
    ],

    graphics: [
        "graphics-illustrations",
    ],

    learning: [
        "ebooks",
    ],

    presentation: [
        "presentation-templates",
    ],
};

const priorities = [
    "relevance",
    "rating",
    "price",
];

const budgets = [
    500,
    1000,
    2000,
    null,
];

const validatePreferences = (body) => {
    const projectType = body?.projectType;

    const maxBudget = body?.maxBudget;

    const priority = body?.priority;

    if (
        typeof projectType !== "string" ||
        !Object.hasOwn(
            projectCategories,
            projectType
        )
    ) {
        throw productError(
            400,
            "Invalid project type."
        );
    }

    if (!budgets.includes(maxBudget)) {
        throw productError(
            400,
            "Invalid budget option."
        );
    }

    if (!priorities.includes(priority)) {
        throw productError(
            400,
            "Invalid recommendation priority."
        );
    }

    return {
        projectType,
        maxBudget,
        priority,
    };
};

const getRecommendationSort = (priority) => {
    if (priority === "price") {
        return {
            effectivePriceInPaisa: 1,
            averageRating: -1,
            totalReviews: -1,
            _id: 1,
        };
    }

    if (priority === "rating") {
        return {
            averageRating: -1,
            totalReviews: -1,
            totalSales: -1,
            _id: -1,
        };
    }

    return {
        totalSales: -1,
        averageRating: -1,
        totalReviews: -1,
        createdAt: -1,
        _id: -1,
    };
};

const getEligibleProductFilter = async (
    db,
    preferences
) => {
    const categories =
        await getActiveCategories(db);

    const allowedSlugs =
        projectCategories[
        preferences.projectType
        ];

    const matchingCategories =
        categories.filter(
            (category) =>
                allowedSlugs.includes(
                    category.slug
                )
        );

    const { filter } =
        await getPublicMarketplaceScope(
            db,
            matchingCategories
        );

    const priceFilter = {
        $gt: 0,
    };

    if (preferences.maxBudget !== null) {
        priceFilter.$lte =
            preferences.maxBudget * 100;
    }

    return {
        ...filter,

        currency: PRODUCT_CURRENCY,

        effectivePriceInPaisa:
            priceFilter,
    };
};

export const getProductRecommendations = async (
    db,
    body
) => {
    const preferences =
        validatePreferences(body);

    const collection =
        db.collection(PRODUCT_COLLECTION);

    const filter =
        await getEligibleProductFilter(
            db,
            preferences
        );

    const candidates = await collection
        .find(filter, {
            projection: publicProjection,
        })
        .sort(
            getRecommendationSort(
                preferences.priority
            )
        )
        .limit(MAX_CANDIDATES)
        .toArray();

    if (candidates.length === 0) {
        return {
            source: "empty",

            products: [],

            message:
                "No available products match your preferences. Try another project type or budget.",
        };
    }

    const aiProducts =
        await rankProductsWithGemini(
            preferences,
            candidates
        );

    const selectedProducts =
        aiProducts ||
        candidates.slice(
            0,
            MAX_RECOMMENDATIONS
        );

    // Recheck availability and pricing after
    // receiving the recommendation result.

    const currentFilter =
        await getEligibleProductFilter(
            db,
            preferences
        );

    const currentProducts =
        await collection
            .find(
                {
                    ...currentFilter,

                    _id: {
                        $in: selectedProducts.map(
                            (product) => product._id
                        ),
                    },
                },
                {
                    projection: publicProjection,
                }
            )
            .toArray();

    const productMap = new Map(
        currentProducts.map(
            (product) => [
                product._id.toString(),
                product,
            ]
        )
    );

    const products = selectedProducts
        .map((product) =>
            productMap.get(
                product._id.toString()
            )
        )
        .filter(Boolean);

    if (products.length === 0) {
        return {
            source: "empty",

            products: [],

            message:
                "The recommended products are no longer available.",
        };
    }

    return {
        source: aiProducts
            ? "ai"
            : "standard",

        products,

        message: aiProducts
            ? "AI recommendations based on your preferences."
            : "Showing standard product recommendations based on your preferences.",
    };
};