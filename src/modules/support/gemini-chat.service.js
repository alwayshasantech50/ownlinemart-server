const MAX_DAILY_CHAT_AI_REQUESTS = 5;

const COLLECTION = "supportAiUsage";

export const ensureSupportAIIndexes = async (db) => {
    await db.collection(COLLECTION).createIndex(
        { expiresAt: 1 },
        { expireAfterSeconds: 0 }
    );
};

const reserveChatAIRequest = async (db) => {
    const today = new Date()
        .toISOString()
        .slice(0, 10);

    try {
        const result = await db
            .collection(COLLECTION)
            .updateOne(
                {
                    _id: today,

                    count: {
                        $lt: MAX_DAILY_CHAT_AI_REQUESTS,
                    },
                },
                {
                    $inc: {
                        count: 1,
                    },

                    $setOnInsert: {
                        expiresAt: new Date(
                            Date.now() +
                            48 * 60 * 60 * 1000
                        ),
                    },
                },
                {
                    upsert: true,
                }
            );

        return (
            result.acknowledged &&
            (
                result.modifiedCount === 1 ||
                result.upsertedCount === 1
            )
        );

    } catch {
        // Use standard support when the daily
        // limit is reached or MongoDB is unavailable.
        return false;
    }
};

export const selectSupportTopicWithGemini = async (
    db,
    matches
) => {
    const apiKey =
        process.env.GEMINI_API_KEY?.trim();

    const model =
        process.env.GEMINI_MODEL?.trim();

    const clientURL =
        process.env.CLIENT_URL?.trim()
            .replace(/\/+$/, "");

    const isLocalDevelopment =
        process.env.NODE_ENV !== "production" &&
        [
            "http://localhost:3000",
            "http://127.0.0.1:3000",
        ].includes(clientURL);

    if (
        process.env.GEMINI_CHAT_ENABLED !== "true" ||
        !isLocalDevelopment ||
        !apiKey ||
        !model ||
        !/^[a-zA-Z0-9._-]+$/.test(model) ||
        matches.length < 2
    ) {
        return null;
    }

    if (!(await reserveChatAIRequest(db))) {
        return null;
    }

    // Only send predefined support categories
    // and matched keywords, never raw user messages.

    const candidates = matches.map((item) => ({
        id: item.topic.id,

        title: item.topic.title,

        keywords: item.matches,

        score: item.score,
    }));

    const prompt = `
Choose the most relevant support topic
from the available candidates.

Consider the matched keywords and scores.

Return exactly one existing topic ID.
Never invent a topic.

Candidates:
${JSON.stringify(candidates)}
`;

    try {
        const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json",
                    "x-goog-api-key": apiKey,
                },

                body: JSON.stringify({
                    systemInstruction: {
                        parts: [
                            {
                                text:
                                    "You classify OwnlineMart marketplace support questions into approved support topics.",
                            },
                        ],
                    },

                    contents: [
                        {
                            parts: [
                                {
                                    text: prompt,
                                },
                            ],
                        },
                    ],

                    generationConfig: {
                        responseMimeType:
                            "application/json",

                        responseJsonSchema: {
                            type: "object",

                            properties: {
                                topicId: {
                                    type: "string",

                                    enum: candidates.map(
                                        (item) => item.id
                                    ),
                                },
                            },

                            required: ["topicId"],
                        },

                        maxOutputTokens: 1024,
                    },
                }),

                cache: "no-store",

                redirect: "error",

                signal: AbortSignal.timeout(10000),
            }
        );

        if (!response.ok) {
            return null;
        }

        const data = await response.json();

        const candidate = data.candidates?.[0];

        if (candidate?.finishReason !== "STOP") {
            return null;
        }

        const text = candidate.content?.parts
            ?.filter((part) => !part.thought)
            .map((part) => part.text || "")
            .join("");

        const result = JSON.parse(text);

        const selected = matches.find(
            (item) =>
                item.topic.id === result.topicId
        );

        return selected?.topic || null;

    } catch {
        return null;
    }
};