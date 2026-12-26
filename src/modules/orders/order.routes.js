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

    router.get(
        "/buyer/active",
        verifyToken,
        verifyBuyer,
        controller.active
    );

    router.get(
        "/buyer/:id",
        verifyToken,
        verifyBuyer,
        controller.details
    );

    return router;
};