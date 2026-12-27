export const reviewError = (statusCode, message) => {
    const error = new Error(message);

    error.statusCode = statusCode;

    error.isOperational = true;

    return error;
};

export const validateReview = (body) => {
    const rating = body?.rating;

    const comment = body?.comment;

    if (
        !Number.isInteger(rating) ||
        rating < 1 ||
        rating > 5
    ) {
        throw reviewError(
            400,
            "Please select a rating between 1 and 5 stars."
        );
    }

    if (
        typeof comment !== "string" ||
        comment.trim().length < 10 ||
        comment.trim().length > 1000
    ) {
        throw reviewError(
            400,
            "Your review must contain 10 to 1000 characters."
        );
    }

    return {
        rating,
        comment: comment.trim(),
    };
};