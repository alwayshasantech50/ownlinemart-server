import { ObjectId } from "mongodb";

import {
    ORDER_COLLECTION,
    ORDER_STATUS,
} from "../orders/order.constants.js";

import {
    PRODUCT_COLLECTION,
} from "../products/product.constants.js";

import {
    PAYMENT_COLLECTION,
    PAYMENT_STATUS,
} from "./payment.constants.js";

import {
    orderError,
} from "../orders/order.validation.js";

export const settlePayment = async (
    db,
    orderId,
    decision
) => {
    const orders = db.collection(
        ORDER_COLLECTION
    );

    const payments = db.collection(
        PAYMENT_COLLECTION
    );

    const products = db.collection(
        PRODUCT_COLLECTION
    );

    return db.client.withSession(
        async (session) =>
            session.withTransaction(
                async () => {
                    const order = await orders.findOne(
                        { _id: new ObjectId(orderId) },
                        { session }
                    );

                    if (!order) {
                        throw orderError(
                            404,
                            "Order not found."
                        );
                    }

                    const payment =
                        await payments.findOne(
                            {
                                orderId: order._id,
                            },
                            { session }
                        );

                    if (!payment) {
                        throw orderError(
                            409,
                            "Payment record is not ready."
                        );
                    }

                    const result = () => ({
                        orderId:
                            order._id.toString(),

                        orderStatus: order.status,

                        paymentStatus: payment.status,
                    });

                    if (
                        payment.transactionId !==
                        order.transactionId ||
                        payment.buyerId !==
                        order.buyerId ||
                        payment.amountInPaisa !==
                        order.totalInPaisa ||
                        payment.currency !==
                        order.currency ||
                        payment.gateway !==
                        "sslcommerz" ||
                        payment.environment !==
                        "sandbox"
                    ) {
                        throw orderError(
                            409,
                            "Order and payment records do not match."
                        );
                    }

                    // Never count the same paid order twice.
                    if (
                        order.status ===
                        ORDER_STATUS.PAID ||
                        payment.status ===
                        PAYMENT_STATUS.VERIFIED ||
                        payment.status ===
                        PAYMENT_STATUS.REVIEW_REQUIRED
                    ) {
                        return result();
                    }

                    if (decision.type === "pending") {
                        return result();
                    }

                    let outcome = decision.type;

                    let reason =
                        decision.reason || "";

                    // A payment arriving after an order was
                    // closed needs investigation.
                    if (
                        outcome === "paid" &&
                        (
                            order.status !==
                            ORDER_STATUS.PENDING ||
                            order.activeCheckout !== true
                        )
                    ) {
                        outcome = "review";

                        reason =
                            "Successful payment received for a closed order.";
                    }

                    if (outcome === "paid") {
                        const alreadyPurchased =
                            await orders.findOne(
                                {
                                    _id: {
                                        $ne: order._id,
                                    },

                                    buyerId: order.buyerId,

                                    status:
                                        ORDER_STATUS.PAID,

                                    "items.productId": {
                                        $in: order.items.map(
                                            (item) =>
                                                item.productId
                                        ),
                                    },
                                },
                                { session }
                            );

                        if (alreadyPurchased) {
                            outcome = "review";

                            reason =
                                "Previously purchased product detected.";
                        }
                    }

                    const now = new Date();

                    const paymentFields = {
                        gatewayStatus:
                            decision.gatewayStatus,

                        updatedAt: now,

                        checkedAt: now,
                    };

                    if (decision.validation) {
                        paymentFields.validation =
                            decision.validation;
                    }

                    if (outcome === "review") {
                        await payments.updateOne(
                            { _id: payment._id },
                            {
                                $set: {
                                    ...paymentFields,

                                    status:
                                        PAYMENT_STATUS.REVIEW_REQUIRED,

                                    reviewReason: reason,
                                },

                                $unset: {
                                    gatewayURL: "",
                                },
                            },
                            { session }
                        );

                        return {
                            ...result(),

                            paymentStatus:
                                PAYMENT_STATUS.REVIEW_REQUIRED,
                        };
                    }

                    if (
                        order.status !==
                        ORDER_STATUS.PENDING
                    ) {
                        return result();
                    }

                    if (outcome === "paid") {
                        await payments.updateOne(
                            { _id: payment._id },
                            {
                                $set: {
                                    ...paymentFields,

                                    status:
                                        PAYMENT_STATUS.VERIFIED,

                                    validatedAt: now,
                                },

                                $unset: {
                                    gatewayURL: "",
                                },
                            },
                            { session }
                        );

                        await orders.updateOne(
                            { _id: order._id },
                            {
                                $set: {
                                    status:
                                        ORDER_STATUS.PAID,

                                    activeCheckout: false,

                                    paidAt: now,

                                    updatedAt: now,
                                },
                            },
                            { session }
                        );

                        // Update verified product sales.
                        for (const item of order.items) {
                            const update =
                                await products.updateOne(
                                    {
                                        _id: new ObjectId(
                                            item.productId
                                        ),
                                    },
                                    {
                                        $inc: {
                                            totalSales:
                                                item.quantity,
                                        },
                                    },
                                    { session }
                                );

                            if (
                                update.matchedCount !== 1
                            ) {
                                throw orderError(
                                    409,
                                    "A purchased product requires review."
                                );
                            }
                        }

                        return {
                            orderId:
                                order._id.toString(),

                            orderStatus:
                                ORDER_STATUS.PAID,

                            paymentStatus:
                                PAYMENT_STATUS.VERIFIED,
                        };
                    }

                    const cancelled =
                        outcome === "cancelled";

                    const orderStatus = cancelled
                        ? ORDER_STATUS.CANCELLED
                        : ORDER_STATUS.FAILED;

                    const paymentStatus = cancelled
                        ? PAYMENT_STATUS.CANCELLED
                        : PAYMENT_STATUS.FAILED;

                    await payments.updateOne(
                        { _id: payment._id },
                        {
                            $set: {
                                ...paymentFields,

                                status: paymentStatus,
                            },

                            $unset: {
                                gatewayURL: "",
                            },
                        },
                        { session }
                    );

                    await orders.updateOne(
                        { _id: order._id },
                        {
                            $set: {
                                status: orderStatus,

                                activeCheckout: false,

                                updatedAt: now,
                            },
                        },
                        { session }
                    );

                    return {
                        orderId:
                            order._id.toString(),

                        orderStatus,

                        paymentStatus,
                    };
                }
            )
    );
};