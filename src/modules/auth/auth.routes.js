import { toNodeHandler } from "better-auth/node";

export const addAuthRoutes = (app, auth) => {
    app.all(
        "/api/auth/*splat",
        toNodeHandler(auth)
    );
};