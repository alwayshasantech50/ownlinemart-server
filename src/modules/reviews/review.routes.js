import { Router } from "express";

import {
    createVerifyToken,
} from "../../middlewares/verifyToken.js";

import {
    verifyBuyer,
    verifySeller,
    verifyAdmin,
} from "../../middlewares/verifyRoles.js";

import {
    createReviewController,
} from "./review.controller.js";

export const createReviewRouter = (
    db,
    auth
) => {
    const router = Router();

    const verifyToken = createVerifyToken(
        db,
        auth
    );

    const controller =
        createReviewController(db);

    // Public product reviews.

    router.get(
        "/public/:productId",
        controller.publicReviews
    );

    // Buyer review management.

    router.get(
        "/buyer",
        verifyToken,
        verifyBuyer,
        controller.buyerReviews
    );

    router.get(
        "/buyer/purchases/:orderId/:productId",
        verifyToken,
        verifyBuyer,
        controller.purchaseReview
    );

    router.put(
        "/buyer/purchases/:orderId/:productId",
        verifyToken,
        verifyBuyer,
        controller.save
    );

    router.delete(
        "/buyer/:reviewId",
        verifyToken,
        verifyBuyer,
        controller.remove
    );

    // Seller customer reviews.

    router.get(
        "/seller",
        verifyToken,
        verifySeller,
        controller.sellerReviews
    );

    // Administrator review management.

    router.get(
        "/admin",
        verifyToken,
        verifyAdmin,
        controller.adminReviews
    );

    router.post(
        "/admin/:reviewId/remove",
        verifyToken,
        verifyAdmin,
        controller.adminRemove
    );

    return router;
};