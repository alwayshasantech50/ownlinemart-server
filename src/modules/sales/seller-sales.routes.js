import { Router } from "express";

import {
    createVerifyToken,
} from "../../middlewares/verifyToken.js";

import {
    verifySeller,
} from "../../middlewares/verifyRoles.js";

import {
    createSellerSalesController,
} from "./seller-sales.controller.js";

export const createSellerSalesRouter = (
    db,
    auth
) => {
    const router = Router();

    const verifyToken = createVerifyToken(
        db,
        auth
    );

    const controller =
        createSellerSalesController(db);

    router.get(
        "/seller",
        verifyToken,
        verifySeller,
        controller.list
    );

    router.get(
        "/seller/overview",
        verifyToken,
        verifySeller,
        controller.overview
    );

    return router;
};