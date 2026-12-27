import {
    listBuyerPurchases,
} from "./buyer-purchase.service.js";

import {
    createBuyerDownload,
} from "./buyer-download.service.js";

export const createBuyerPurchaseController = (db) => {
    const list = async (
        req,
        res,
        next
    ) => {
        try {
            const result = await listBuyerPurchases(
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

    const download = async (
        req,
        res,
        next
    ) => {
        try {
            const result = await createBuyerDownload(
                db,
                req.user.id,
                req.params.orderId,
                req.params.productId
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
        download,
    };
};