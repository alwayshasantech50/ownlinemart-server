import {
    listSellerProducts,
    getSellerProduct,
    updateSellerProduct,
    archiveSellerProduct,
} from "./seller-product.service.js";

export const createSellerProductController = (db) => {
    const list = async (req, res, next) => {
        try {
            const result = await listSellerProducts(
                db,
                req.user.id,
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

    const details = async (req, res, next) => {
        try {
            const product = await getSellerProduct(
                db,
                req.user.id,
                req.params.id
            );

            res.set("Cache-Control", "no-store");

            res.send({
                success: true,
                product,
            });
        } catch (error) {
            next(error);
        }
    };

    const update = async (req, res, next) => {
        try {
            const product = await updateSellerProduct(
                db,
                req.user.id,
                req.params.id,
                req.body
            );

            res.set("Cache-Control", "no-store");

            res.send({
                success: true,

                message:
                    "Product updated and submitted for approval!",

                product,
            });
        } catch (error) {
            next(error);
        }
    };

    const archive = async (req, res, next) => {
        try {
            const product = await archiveSellerProduct(
                db,
                req.user.id,
                req.params.id,
                req.body
            );

            res.set("Cache-Control", "no-store");

            res.send({
                success: true,
                message: "Product archived.",
                product,
            });
        } catch (error) {
            next(error);
        }
    };

    return {
        list,
        details,
        update,
        archive,
    };
};