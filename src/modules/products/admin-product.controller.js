import {
    listAdminProducts,
    getAdminProduct,
    moderateProduct,
} from "./admin-product.service.js";

export const createAdminProductController = (db) => {
    const list = async (req, res, next) => {
        try {
            const result = await listAdminProducts(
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
            const product = await getAdminProduct(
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

    const moderate = async (req, res, next) => {
        try {
            const result = await moderateProduct(
                db,
                req.user.id,
                req.params.id,
                req.body
            );

            const messages = {
                approve: "Product approved successfully!",
                reject: "Product rejected successfully.",
                archive: "Product archived successfully.",
                delete: "Product deleted successfully.",
            };

            res.set("Cache-Control", "no-store");

            res.send({
                success: true,

                message: messages[result.action],

                product: result.product,
            });
        } catch (error) {
            next(error);
        }
    };

    return {
        list,
        details,
        moderate,
    };
};