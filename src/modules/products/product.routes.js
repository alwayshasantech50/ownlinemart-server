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

export const createProductRouter = (db, auth) => {
    const router = Router();

    const verifyToken = createVerifyToken(
        db,
        auth
    );

    const controller = createProductController(db);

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

    return router;
};