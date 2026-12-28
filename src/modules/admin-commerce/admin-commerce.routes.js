import { Router } from "express";

import {
    createVerifyToken,
} from "../../middlewares/verifyToken.js";

import {
    verifyAdmin,
} from "../../middlewares/verifyRoles.js";

import {
    createAdminCommerceController,
} from "./admin-commerce.controller.js";

export const createAdminCommerceRouter = (
    db,
    auth
) => {
    const router = Router();

    const verifyToken = createVerifyToken(
        db,
        auth
    );

    const controller =
        createAdminCommerceController(db);

    router.get(
        "/overview",
        verifyToken,
        verifyAdmin,
        controller.overview
    );

    router.get(
        "/orders",
        verifyToken,
        verifyAdmin,
        controller.orders
    );

    router.get(
        "/payments",
        verifyToken,
        verifyAdmin,
        controller.payments
    );

    return router;
};