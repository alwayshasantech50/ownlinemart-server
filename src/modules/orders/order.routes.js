import { Router } from "express";

import {
    createVerifyToken,
} from "../../middlewares/verifyToken.js";

import {
    verifyBuyer,
} from "../../middlewares/verifyRoles.js";

import {
    createOrderController,
} from "./order.controller.js";

import {
    createBuyerPurchaseController,
} from "./buyer-purchase.controller.js";

export const createOrderRouter = (
    db,
    auth
) => {
    const router = Router();

    const verifyToken = createVerifyToken(
        db,
        auth
    );

    const controller =
        createOrderController(db);

    const purchaseController =
        createBuyerPurchaseController(db);

    router.get(
        "/buyer/overview",
        verifyToken,
        verifyBuyer,
        controller.overview
    );

    router.get(
        "/buyer/active",
        verifyToken,
        verifyBuyer,
        controller.active
    );

    router.get(
        "/buyer/purchases",
        verifyToken,
        verifyBuyer,
        purchaseController.list
    );

    router.post(
        "/buyer/purchases/:orderId/:productId/download",
        verifyToken,
        verifyBuyer,
        purchaseController.download
    );

    router.get(
        "/buyer/:id",
        verifyToken,
        verifyBuyer,
        controller.details
    );

    return router;
};