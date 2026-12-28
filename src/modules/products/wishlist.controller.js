import {
    getBuyerWishlist,
    saveWishlistProduct,
    removeWishlistProduct,
} from "./wishlist.service.js";

export const createWishlistController = (db) => {
    const list = async (
        req,
        res,
        next
    ) => {
        try {
            const wishlist =
                await getBuyerWishlist(
                    db,
                    req.user.id
                );

            res.set(
                "Cache-Control",
                "no-store"
            );

            res.send({
                success: true,
                buyerId: req.user.id,
                ...wishlist,
            });
        } catch (error) {
            next(error);
        }
    };

    const save = async (
        req,
        res,
        next
    ) => {
        try {
            const result =
                await saveWishlistProduct(
                    db,
                    req.user.id,
                    req.params.productId
                );

            res.set(
                "Cache-Control",
                "no-store"
            );

            res.send({
                success: true,
                buyerId: req.user.id,
                message:
                    "Product saved to your wishlist.",

                ...result,
            });
        } catch (error) {
            next(error);
        }
    };

    const remove = async (
        req,
        res,
        next
    ) => {
        try {
            const result =
                await removeWishlistProduct(
                    db,
                    req.user.id,
                    req.params.productId
                );

            res.set(
                "Cache-Control",
                "no-store"
            );

            res.send({
                success: true,
                buyerId: req.user.id,
                message:
                    "Product removed from your wishlist.",

                ...result,
            });
        } catch (error) {
            next(error);
        }
    };

    return {
        list,
        save,
        remove,
    };
};