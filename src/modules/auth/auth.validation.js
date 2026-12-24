export const validateRegistration = (body = {}) => {
    const { name, email, image, password } = body;

    if (
        typeof name !== "string" ||
        name.trim().length < 2 ||
        name.trim().length > 80
    ) {
        return "Name must contain between 2 and 80 characters.";
    }

    if (
        typeof email !== "string" ||
        email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
        return "Please enter a valid email address.";
    }

    if (typeof image !== "string" || !image.trim()) {
        return "Please provide a profile photo URL.";
    }

    if (image.length > 2048) {
        return "Profile photo URL is too long.";
    }

    try {
        const imageURL = new URL(image);

        if (
            imageURL.protocol !== "https:" ||
            imageURL.username ||
            imageURL.password
        ) {
            return "Please provide a valid HTTPS image URL.";
        }
    } catch {
        return "Please provide a valid profile photo URL.";
    }

    if (typeof password !== "string") {
        return "Please enter a password.";
    }

    if (password.length < 6) {
        return "Password must contain at least 6 characters.";
    }

    if (password.length > 128) {
        return "Password cannot exceed 128 characters.";
    }

    if (!/[A-Z]/.test(password)) {
        return "Password must contain an uppercase letter.";
    }

    if (!/[a-z]/.test(password)) {
        return "Password must contain a lowercase letter.";
    }

    return null;
};