import {
    getBuyerOrder,
    getActiveBuyerOrder,
} from "./order.service.js";

import {
    getBuyerOverview,
} from "./buyer-analytics.service.js";

import {
    PAYMENT_COLLECTION,
} from "../payments/payment.constants.js";

export const createOrderController = (db) => {
    const details = async (
        req,
        res,
        next
    ) => {
        try {
            const order = await getBuyerOrder(
                db,
                req.user.id,
                req.params.id
            );

            const payment = await db
                .collection(PAYMENT_COLLECTION)
                .findOne(
                    {
                        orderId: order._id,
                        buyerId: req.user.id,
                    },
                    {
                        projection: {
                            status: 1,
                        },
                    }
                );

            res.set("Cache-Control", "no-store");

            res.send({
                success: true,

                order,

                paymentStatus:
                    payment?.status || null,
            });

        } catch (error) {
            next(error);
        }
    };

    const active = async (
        req,
        res,
        next
    ) => {
        try {
            const order =
                await getActiveBuyerOrder(
                    db,
                    req.user.id
                );

            res.set("Cache-Control", "no-store");

            res.send({
                success: true,

                activeOrder: order
                    ? {
                        orderId:
                            order._id.toString(),

                        transactionId:
                            order.transactionId,

                        totalInPaisa:
                            order.totalInPaisa,

                        status: order.status,
                    }
                    : null,
            });

        } catch (error) {
            next(error);
        }
    };

    const overview = async (
        req,
        res,
        next
    ) => {
        try {
            const result =
                await getBuyerOverview(
                    db,
                    req.user.id
                );

            res.set("Cache-Control", "no-store");

            res.send({
                success: true,

                ...result,
            });

        } catch (error) {
            next(error);
        }
    };

    return {
        details,
        active,
        overview,
    };
};