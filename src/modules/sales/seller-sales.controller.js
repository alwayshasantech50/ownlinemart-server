import {
    listSellerSales,
} from "./seller-sales.service.js";

import {
    getSellerOverview,
} from "./seller-analytics.service.js";

export const createSellerSalesController = (db) => {
    const list = async (
        req,
        res,
        next
    ) => {
        try {
            const result = await listSellerSales(
                db,
                req.user.id,
                req.query
            );

            res.set(
                "Cache-Control",
                "no-store"
            );

            res.send({
                success: true,

                ...result,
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
                await getSellerOverview(
                    db,
                    req.user.id
                );

            res.set(
                "Cache-Control",
                "no-store"
            );

            res.send({
                success: true,

                ...result,
            });
        } catch (error) {
            next(error);
        }
    };

    return {
        list,
        overview,
    };
};