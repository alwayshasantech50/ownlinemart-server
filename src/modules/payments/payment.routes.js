import {
    Router,
    urlencoded,
} from "express";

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

    const parseGatewayForm = urlencoded({
        extended: false,

        limit: "32kb",

        parameterLimit: 100,
    });

    router.post(
        "/buyer/initiate",
        verifyToken,
        verifyBuyer,
        controller.initiate
    );

    router.post(
        "/buyer/:id/reconcile",
        verifyToken,
        verifyBuyer,
        controller.reconcile
    );

    router.post(
        "/buyer/:id/resume",
        verifyToken,
        verifyBuyer,
        controller.resume
    );

    router.post(
        "/callback/:outcome/:orderId",
        parseGatewayForm,
        controller.callback
    );

    router.post(
        "/ipn",
        parseGatewayForm,
        controller.ipn
    );

    return router;
};