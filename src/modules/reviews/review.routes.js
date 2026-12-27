import { Router } from "express";

import {
    createVerifyToken,
} from "../../middlewares/verifyToken.js";

import {
    verifyBuyer,
    verifySeller,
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

    router.get(
        "/public/:productId",
        controller.publicReviews
    );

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

    router.get(
        "/seller",
        verifyToken,
        verifySeller,
        controller.sellerReviews
    );

    return router;
};