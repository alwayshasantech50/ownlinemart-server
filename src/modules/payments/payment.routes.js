import { Router } from "express";

import {
    createVerifyToken,
} from "../../middlewares/verifyToken.js";

import {
    verifyBuyer,
} from "../../middlewares/verifyRoles.js";

import {
    createPaymentController,
} from "./payment.controller.js";

export const createPaymentRouter = (
    db,
    auth
) => {
    const router = Router();

    const verifyToken = createVerifyToken(
        db,
        auth
    );

    const controller =
        createPaymentController(db);

    router.post(
        "/buyer/initiate",
        verifyToken,
        verifyBuyer,
        controller.initiate
    );

    router.post(
        "/callback/:outcome/:orderId",
        controller.callback
    );

    router.post(
        "/ipn",
        controller.ipn
    );

    return router;
};