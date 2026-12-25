import "dotenv/config";

import express from "express";

import {
    configureApp,
} from "./src/app.js";

import {
    connectDatabase,
} from "./src/config/database.js";

const port = Number(
    process.env.PORT || 7000
);

const database = await connectDatabase();

const app = express();

await configureApp(app, database);

if (!process.env.VERCEL) {
    app.listen(port, () => {
        console.log(
            `Server is running on http://localhost:${port}`
        );
    });
}

export default app;