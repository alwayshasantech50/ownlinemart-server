import {
    listAdminOrders,
    listAdminPayments,
} from "./admin-commerce.service.js";

import {
    getAdminCommerceOverview,
} from "./admin-analytics.service.js";

export const createAdminCommerceController = (
    db
) => {
    const overview = async (
        req,
        res,
        next
    ) => {
        try {
            const result =
                await getAdminCommerceOverview(db);

            res.set("Cache-Control", "no-store");

            res.send({
                success: true,

                ...result,
            });

        } catch (error) {
            next(error);
        }
    };

    const orders = async (
        req,
        res,
        next
    ) => {
        try {
            const result =
                await listAdminOrders(
                    db,
                    req.query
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

    const payments = async (
        req,
        res,
        next
    ) => {
        try {
            const result =
                await listAdminPayments(
                    db,
                    req.query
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
        overview,

        orders,

        payments,
    };
};