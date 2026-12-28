import {
    PRODUCT_COLLECTION,
} from "./product.constants.js";

import {
    publicProjection,
    getActiveCategories,
    getPublicMarketplaceScope,
} from "./public-product.service.js";

export const getMarketplaceHome = async (db) => {
    const categories =
        await getActiveCategories(db);

    const {
        filter,
        sellers,
    } = await getPublicMarketplaceScope(
        db,
        categories
    );

    const collection = db.collection(
        PRODUCT_COLLECTION
    );

    const [result] = await collection.aggregate([
        {
            $match: filter,
        },

        {
            $facet: {
                featuredProducts: [
                    {
                        $sort: {
                            averageRating: -1,

                            totalReviews: -1,

                            totalSales: -1,

                            createdAt: -1,

                            _id: -1,
                        },
                    },

                    {
                        $limit: 4,
                    },

                    {
                        $project: publicProjection,
                    },
                ],

                bestSellingProducts: [
                    {
                        $match: {
                            totalSales: {
                                $gt: 0,
                            },
                        },
                    },

                    {
                        $sort: {
                            totalSales: -1,

                            averageRating: -1,

                            totalReviews: -1,

                            _id: -1,
                        },
                    },

                    {
                        $limit: 4,
                    },

                    {
                        $project: publicProjection,
                    },
                ],

                latestProducts: [
                    {
                        $sort: {
                            createdAt: -1,

                            _id: -1,
                        },
                    },

                    {
                        $limit: 4,
                    },

                    {
                        $project: publicProjection,
                    },
                ],

                categoryCounts: [
                    {
                        $group: {
                            _id: "$categoryId",

                            productCount: {
                                $sum: 1,
                            },
                        },
                    },
                ],

                creatorStatistics: [
                    {
                        $group: {
                            _id: "$sellerId",

                            totalProducts: {
                                $sum: 1,
                            },

                            totalSales: {
                                $sum: "$totalSales",
                            },

                            totalReviews: {
                                $sum: "$totalReviews",
                            },
                        },
                    },

                    {
                        $sort: {
                            totalSales: -1,

                            totalProducts: -1,

                            totalReviews: -1,

                            _id: 1,
                        },
                    },

                    {
                        $limit: 4,
                    },
                ],

                summary: [
                    {
                        $group: {
                            _id: null,

                            totalProducts: {
                                $sum: 1,
                            },

                            totalSales: {
                                $sum: "$totalSales",
                            },

                            totalReviews: {
                                $sum: "$totalReviews",
                            },
                        },
                    },
                ],
            },
        },
    ]).toArray();

    const categoryCounts = new Map(
        (result?.categoryCounts || []).map(
            (item) => [
                item._id.toString(),
                item.productCount,
            ]
        )
    );

    const publicCategories = categories.map(
        (category) => ({
            _id: category._id.toString(),

            name: category.name,

            slug: category.slug,

            description:
                category.description || "",

            productCount:
                categoryCounts.get(
                    category._id.toString()
                ) || 0,
        })
    );

    const sellerMap = new Map(
        sellers.map(
            (seller) => [
                seller.id,
                seller,
            ]
        )
    );

    const featuredCreators = (
        result?.creatorStatistics || []
    ).map((item) => {
        const seller = sellerMap.get(
            item._id
        );

        if (!seller) {
            return null;
        }

        return {
            id: seller.id,

            name: seller.name,

            image: seller.image,

            totalProducts:
                item.totalProducts,

            totalSales:
                item.totalSales,

            totalReviews:
                item.totalReviews,
        };
    }).filter(Boolean);

    const summary =
        result?.summary?.[0];

    return {
        featuredProducts:
            result?.featuredProducts || [],

        bestSellingProducts:
            result?.bestSellingProducts || [],

        latestProducts:
            result?.latestProducts || [],

        categories: publicCategories,

        featuredCreators,

        summary: {
            totalProducts:
                summary?.totalProducts || 0,

            totalCreators:
                sellers.length,

            totalCategories:
                publicCategories.length,

            totalSales:
                summary?.totalSales || 0,

            totalReviews:
                summary?.totalReviews || 0,
        },
    };
};