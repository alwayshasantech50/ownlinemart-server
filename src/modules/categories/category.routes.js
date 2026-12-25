import { Router } from "express";

import {
    createVerifyToken,
} from "../../middlewares/verifyToken.js";

import {
    verifyAdmin,
} from "../../middlewares/verifyRoles.js";

import {
    createCategoryController,
} from "./category.controller.js";

export const createCategoryRouter = (db, auth) => {
    const router = Router();

    const verifyToken = createVerifyToken(db, auth);

    const controller = createCategoryController(db);

    router.get(
        "/",
        controller.listActive
    );

    router.get(
        "/admin",
        verifyToken,
        verifyAdmin,
        controller.listAll
    );

    router.post(
        "/admin",
        verifyToken,
        verifyAdmin,
        controller.add
    );

    router.patch(
        "/admin/:id/status",
        verifyToken,
        verifyAdmin,
        controller.changeStatus
    );

    return router;
};