import {
    getBuyerOrder,
} from "./order.service.js";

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

    return {
        details,
    };
};