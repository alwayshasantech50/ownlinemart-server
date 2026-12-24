import { Router } from "express";

import {
    createHealthService,
} from "./health.service.js";

import {
    createHealthController,
} from "./health.controller.js";

export const createHealthRouter = (db) => {
    const router = Router();

    const healthService = createHealthService(db);

    const healthController =
        createHealthController(healthService);

    router.get(
        "/",
        healthController.getHealth
    );

    return router;
};