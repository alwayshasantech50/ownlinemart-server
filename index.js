import express from "express";
import cors from "cors";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const port = process.env.PORT || 7000;

app.use(
    cors({
        origin: process.env.CLIENT_URL,
        credentials: true,
    })
);

app.use(express.json());

app.get("/", (_req, res) => {
    res.send("OwnlineMart server is running");
});

app.get("/api/health", (_req, res) => {
    res.status(200).send({
        success: true,
        message: "OwnlineMart API is healthy",
    });
});

app.listen(port, () => {
    console.log(`Server is running on http://localhost:${port}`);
});