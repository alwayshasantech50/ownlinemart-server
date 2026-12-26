import { Router } from "express";

import {
    createVerifyToken,
} from "../../middlewares/verifyToken.js";

import {
    verifySeller,
} from "../../middlewares/verifyRoles.js";

import {
    createProductController,
} from "./product.controller.js";

import {
    createSellerProductController,
} from "./seller-product.controller.js";

export const createProductRouter = (db, auth) => {
    const router = Router();

    const verifyToken = createVerifyToken(
        db,
        auth
    );

    const controller = createProductController(db);

    const sellerController =
        createSellerProductController(db);

    // Existing upload routes

    router.get(
        "/seller/uploads",
        verifyToken,
        verifySeller,
        controller.getDraft
    );

    router.post(
        "/seller/uploads",
        verifyToken,
        verifySeller,
        controller.prepare
    );

    router.post(
        "/seller/uploads/:id/submit",
        verifyToken,
        verifySeller,
        controller.submit
    );

    router.delete(
        "/seller/uploads/:id",
        verifyToken,
        verifySeller,
        controller.discard
    );

    // Seller product management routes

    router.get(
        "/seller/products",
        verifyToken,
        verifySeller,
        sellerController.list
    );

    router.get(
        "/seller/products/:id",
        verifyToken,
        verifySeller,
        sellerController.details
    );

    router.patch(
        "/seller/products/:id",
        verifyToken,
        verifySeller,
        sellerController.update
    );

    router.patch(
        "/seller/products/:id/archive",
        verifyToken,
        verifySeller,
        sellerController.archive
    );

    return router;
};