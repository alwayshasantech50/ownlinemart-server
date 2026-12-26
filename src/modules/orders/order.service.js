import { ObjectId } from "mongodb";

import {
    createHash,
} from "node:crypto";

import {
    ORDER_COLLECTION,
    ORDER_STATUS,
    ORDER_CURRENCY,
    PLATFORM_COMMISSION_PERCENTAGE,
} from "./order.constants.js";

import {
    orderError,
} from "./order.validation.js";

import {
    getCartQuote,
} from "../products/cart.service.js";

export const ensureOrderIndexes = async (db) => {
    const collection = db.collection(
        ORDER_COLLECTION
    );

    await collection.createIndex(
        { buyerId: 1 },
        {
            name: "one_active_checkout_per_buyer",

            unique: true,

            partialFilterExpression: {
                activeCheckout: true,
            },
        }
    );

    await collection.createIndex(
        { transactionId: 1 },
        { unique: true }
    );

    await collection.createIndex({
        buyerId: 1,
        status: 1,
        createdAt: -1,
    });

    await collection.createIndex({
        "items.sellerId": 1,
        status: 1,
        createdAt: -1,
    });
};

export const getCheckoutFingerprint = (input) => {
    const information = {
        productIds: [
            ...input.productIds,
        ].sort(),

        expectedTotalInPaisa:
            input.expectedTotalInPaisa,

        billing: input.billing,
    };

    return createHash("sha256")
        .update(JSON.stringify(information))
        .digest("hex");
};

export const getActiveBuyerOrder = async (
    db,
    buyerId
) => {
    return db
        .collection(ORDER_COLLECTION)
        .findOne({
            buyerId,
            activeCheckout: true,
        });
};

export const ensureProductsNotPurchased = async (
    db,
    buyerId,
    productIds
) => {
    const existing = await db
        .collection(ORDER_COLLECTION)
        .findOne({
            buyerId,

            status: ORDER_STATUS.PAID,

            "items.productId": {
                $in: productIds,
            },
        });

    if (existing) {
        throw orderError(
            409,
            "Your order contains a product you already purchased."
        );
    }
};

export const createPendingOrder = async (
    db,
    buyer,
    input
) => {
    await ensureProductsNotPurchased(
        db,
        buyer.id,
        input.productIds
    );

    const quote = await getCartQuote(
        db,
        {
            productIds: input.productIds,
        }
    );

    if (
        quote.unavailableIds.length > 0 ||
        quote.items.length !== input.productIds.length
    ) {
        throw orderError(
            409,
            "One or more selected products are no longer available."
        );
    }

    if (
        quote.summary.totalInPaisa !==
        input.expectedTotalInPaisa
    ) {
        throw orderError(
            409,
            "Product prices have changed. Refresh your checkout."
        );
    }

    // SSLCommerz sandbox transaction limits.
    if (
        quote.summary.totalInPaisa < 1000 ||
        quote.summary.totalInPaisa > 50000000
    ) {
        throw orderError(
            400,
            "The order total must be between 10 and 500,000 BDT."
        );
    }

    const items = quote.items.map((product) => {
        const grossSaleInPaisa =
            product.effectivePriceInPaisa;

        const commissionInPaisa = Math.round(
            grossSaleInPaisa *
            PLATFORM_COMMISSION_PERCENTAGE / 100
        );

        return {
            ...product,

            quantity: 1,

            grossSaleInPaisa,

            commissionInPaisa,

            sellerEarningsInPaisa:
                grossSaleInPaisa -
                commissionInPaisa,
        };
    });

    const id = new ObjectId();

    const now = new Date();

    const order = {
        _id: id,

        transactionId: `OM${id.toString()}`,

        buyerId: buyer.id,

        buyerName: buyer.name,

        items,

        subtotalInPaisa:
            quote.summary.subtotalInPaisa,

        discountInPaisa:
            quote.summary.discountInPaisa,

        totalInPaisa:
            quote.summary.totalInPaisa,

        platformCommissionInPaisa:
            items.reduce(
                (total, item) =>
                    total + item.commissionInPaisa,
                0
            ),

        sellerEarningsInPaisa:
            items.reduce(
                (total, item) =>
                    total + item.sellerEarningsInPaisa,
                0
            ),

        currency: ORDER_CURRENCY,

        status: ORDER_STATUS.PENDING,

        activeCheckout: true,

        checkoutFingerprint:
            getCheckoutFingerprint(input),

        createdAt: now,

        updatedAt: now,
    };

    const collection = db.collection(
        ORDER_COLLECTION
    );

    try {
        await collection.insertOne(order);
    } catch (error) {
        if (error.code === 11000) {
            throw orderError(
                409,
                "A checkout is already in progress. Please try again."
            );
        }

        throw error;
    }

    // Check ownership again after obtaining
    // the unique active-checkout reservation.
    try {
        await ensureProductsNotPurchased(
            db,
            buyer.id,
            input.productIds
        );
    } catch (error) {
        await collection.updateOne(
            { _id: id },
            {
                $set: {
                    status: ORDER_STATUS.FAILED,
                    activeCheckout: false,
                    updatedAt: new Date(),
                },
            }
        );

        throw error;
    }

    return order;
};

export const getBuyerOrder = async (
    db,
    buyerId,
    id
) => {
    if (
        typeof id !== "string" ||
        !/^[a-fA-F0-9]{24}$/.test(id)
    ) {
        throw orderError(
            400,
            "Invalid order ID."
        );
    }

    const order = await db
        .collection(ORDER_COLLECTION)
        .findOne(
            {
                _id: new ObjectId(id),
                buyerId,
            },
            {
                projection: {
                    transactionId: 1,
                    buyerName: 1,
                    items: 1,
                    subtotalInPaisa: 1,
                    discountInPaisa: 1,
                    totalInPaisa: 1,
                    currency: 1,
                    status: 1,
                    createdAt: 1,
                    paidAt: 1,
                },
            }
        );

    if (!order) {
        throw orderError(
            404,
            "Order not found in your account."
        );
    }

    return order;
};