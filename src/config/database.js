import { MongoClient } from "mongodb";

export const connectDatabase = async () => {
    const uri = process.env.MONGODB_URI?.trim();

    const dbName =
        process.env.MONGODB_DB_NAME ||
        "ownlinemartDB";

    if (!uri) {
        throw new Error(
            "MONGODB_URI is missing from .env."
        );
    }

    const client = new MongoClient(uri, {
        serverSelectionTimeoutMS: 10000,
        connectTimeoutMS: 10000,
        socketTimeoutMS: 15000,
        maxPoolSize: 10,
    });

    try {
        await client.connect();

        const db = client.db(dbName);

        await db.command({
            ping: 1,
        });

        console.log(
            `MongoDB connected: ${db.databaseName}`
        );

        return {
            client,
            db,
        };
    } catch (error) {
        await client.close().catch(() => { });

        console.error(
            "MongoDB connection failed:",
            error.name,
            error.code || ""
        );

        throw new Error(
            "Unable to connect to MongoDB. Check your Atlas credentials and network access."
        );
    }
};