import { ObjectId } from "mongodb";

export const ACCOUNT_PROJECTION = {
    name: 1,
    email: 1,
    image: 1,
    phone: 1,
    bio: 1,
    role: 1,
    accountStatus: 1,
    emailVerified: 1,
    createdAt: 1,
    updatedAt: 1,
};

const getIdCandidates = (id) => {
    if (
        typeof id !== "string" ||
        !id ||
        id.length > 128
    ) {
        return [];
    }

    if (/^[a-fA-F0-9]{24}$/.test(id)) {
        return [
            new ObjectId(id),
            id,
        ];
    }

    return [id];
};

export const findAuthUserById = async (
    db,
    userId,
    session
) => {
    const ids = getIdCandidates(userId);

    if (!ids.length) {
        return null;
    }

    return db.collection("user").findOne(
        {
            _id: {
                $in: ids,
            },
        },
        {
            projection: ACCOUNT_PROJECTION,

            ...(session ? { session } : {}),
        }
    );
};

export const findActiveSession = async (db, sessionId) => {
    const ids = getIdCandidates(sessionId);

    if (!ids.length) {
        return null;
    }

    return db.collection("session").findOne(
        {
            _id: {
                $in: ids,
            },

            expiresAt: {
                $gt: new Date(),
            },
        },
        {
            projection: {
                userId: 1,
                expiresAt: 1,
            },
        }
    );
};

export const getPublicAccount = (user) => {
    return {
        id: user._id.toString(),

        name: user.name,

        email: user.email,

        image: user.image || "",

        phone: user.phone || "",

        bio: user.bio || "",

        role: user.role,

        accountStatus: user.accountStatus,

        emailVerified: Boolean(user.emailVerified),

        createdAt: user.createdAt,

        updatedAt: user.updatedAt,
    };
};