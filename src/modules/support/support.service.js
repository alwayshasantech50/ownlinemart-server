import {
    getSupportMatches,
    defaultSupportAnswer,
} from "./support-knowledge.js";

import {
    selectSupportTopicWithGemini,
} from "./gemini-chat.service.js";

export const getSupportReply = async (
    db,
    message
) => {
    const matches = getSupportMatches(message);

    if (matches.length === 0) {
        return {
            source: "standard",

            topic: "general",

            ...defaultSupportAnswer,
        };
    }

    const aiTopic =
        await selectSupportTopicWithGemini(
            db,
            matches
        );

    const selectedTopic =
        aiTopic || matches[0].topic;

    return {
        source: aiTopic ? "ai" : "standard",

        topic: selectedTopic.id,

        answer: selectedTopic.answer,

        links: selectedTopic.links,
    };
};