import {
    listPublicProductReviews,
    listBuyerReviews,
    listSellerReviews,
    getBuyerPurchaseReview,
    saveBuyerReview,
    deleteBuyerReview,
    listAdminReviews,
    removeAdminReview,
} from "./review.service.js";

export const createReviewController = (db) => {
    const publicReviews = async (
        req,
        res,
        next
    ) => {
        try {
            const result =
                await listPublicProductReviews(
                    db,
                    req.params.productId,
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

    const buyerReviews = async (
        req,
        res,
        next
    ) => {
        try {
            const result = await listBuyerReviews(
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

    const sellerReviews = async (
        req,
        res,
        next
    ) => {
        try {
            const result = await listSellerReviews(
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

    const purchaseReview = async (
        req,
        res,
        next
    ) => {
        try {
            const result = await getBuyerPurchaseReview(
                db,
                req.user.id,
                req.params.orderId,
                req.params.productId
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

    const save = async (
        req,
        res,
        next
    ) => {
        try {
            const review = await saveBuyerReview(
                db,
                req.user,
                req.params.orderId,
                req.params.productId,
                req.body
            );

            res.set("Cache-Control", "no-store");

            res.send({
                success: true,

                message:
                    "Your product review has been saved.",

                review,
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
            await deleteBuyerReview(
                db,
                req.user.id,
                req.params.reviewId
            );

            res.set("Cache-Control", "no-store");

            res.send({
                success: true,

                message:
                    "Your review has been deleted.",
            });
        } catch (error) {
            next(error);
        }
    };

    const adminReviews = async (
        req,
        res,
        next
    ) => {
        try {
            const result =
                await listAdminReviews(
                    db,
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

    const adminRemove = async (
        req,
        res,
        next
    ) => {
        try {
            const result =
                await removeAdminReview(
                    db,
                    req.user.id,
                    req.params.reviewId,
                    req.body
                );

            res.set(
                "Cache-Control",
                "no-store"
            );

            res.send({
                success: true,

                message:
                    "Review removed and product rating updated successfully.",

                ...result,
            });

        } catch (error) {
            next(error);
        }
    };

    return {
        publicReviews,
        buyerReviews,
        sellerReviews,
        purchaseReview,
        save,
        remove,
        adminReviews,
        adminRemove,
    };
};