import "dotenv/config";

import express from "express";

import {
    configureApp,
} from "./src/app.js";

const app = express();

const port = Number(
    process.env.PORT || 7000
);

configureApp(app);

if (!process.env.VERCEL) {
    app.listen(port, () => {
        console.log(
            `Server is running on http://localhost:${port}`
        );
    });
}

export default app;