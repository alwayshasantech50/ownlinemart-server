import {
    listPublicProducts,
    getPublicProduct,
} from "./public-product.service.js";

export const createPublicProductController = (db) => {
    const list = async (req, res, next) => {
        try {
            const result = await listPublicProducts(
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

    const details = async (req, res, next) => {
        try {
            const product = await getPublicProduct(
                db,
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

    return {
        list,
        details,
    };
};