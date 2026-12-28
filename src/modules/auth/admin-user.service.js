import { ObjectId } from "mongodb";

import {
    USER_ROLES,
    ACCOUNT_STATUS,
    isActiveAccount,
} from "./auth.constants.js";

import {
    findAuthUserById,
} from "./auth.service.js";

import {
    createApiError,
} from "../../utils/apiError.js";

import {
    APPLICATION_STATUS,
    SELLER_APPLICATION_COLLECTION,
} from "../seller-applications/seller-application.constants.js";


const USER_COLLECTION = "user";

const userProjection = {
    _id: 1,
    name: 1,
    email: 1,
    image: 1,
    role: 1,
    accountStatus: 1,
    emailVerified: 1,
    createdAt: 1,
    updatedAt: 1,
};

const allowedRoles = [
    "all",
    "buyer",
    "seller",
    "admin",
];

const allowedStatuses = [
    "all",
    ACCOUNT_STATUS.ACTIVE,
    ACCOUNT_STATUS.BLOCKED,
    "inactive",
];

const escapeSearch = (value) =>
    value.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
    );

const getPageNumber = (
    value,
    fallback,
    maximum
) => {
    if (value === undefined) {
        return fallback;
    }

    if (
        typeof value !== "string" ||
        !/^\d+$/.test(value) ||
        !Number.isSafeInteger(Number(value)) ||
        Number(value) < 1 ||
        Number(value) > maximum
    ) {
        return null;
    }

    return Number(value);
};

export const validateAdminUserQuery = (query) => {
    const search = query.search ?? "";

    const role = query.role ?? "all";

    const status = query.status ?? "all";

    const page = getPageNumber(
        query.page,
        1,
        10000
    );

    const pageSize = getPageNumber(
        query.pageSize,
        10,
        24
    );

    if (
        typeof search !== "string" ||
        search.length > 100 ||
        !allowedRoles.includes(role) ||
        !allowedStatuses.includes(status) ||
        page === null ||
        pageSize === null
    ) {
        return null;
    }

    return {
        search: search.trim(),
        role,
        status,
        page,
        pageSize,
    };
};

const getUserStatistics = async (db) => {
    const [statistics] = await db
        .collection(USER_COLLECTION)
        .aggregate([
            {
                $group: {
                    _id: null,

                    totalUsers: {
                        $sum: 1,
                    },

                    buyers: {
                        $sum: {
                            $cond: [
                                {
                                    $eq: [
                                        "$role",
                                        "buyer",
                                    ],
                                },
                                1,
                                0,
                            ],
                        },
                    },

                    sellers: {
                        $sum: {
                            $cond: [
                                {
                                    $eq: [
                                        "$role",
                                        "seller",
                                    ],
                                },
                                1,
                                0,
                            ],
                        },
                    },

                    admins: {
                        $sum: {
                            $cond: [
                                {
                                    $eq: [
                                        "$role",
                                        "admin",
                                    ],
                                },
                                1,
                                0,
                            ],
                        },
                    },

                    activeUsers: {
                        $sum: {
                            $cond: [
                                {
                                    $eq: [
                                        "$accountStatus",
                                        "active",
                                    ],
                                },
                                1,
                                0,
                            ],
                        },
                    },
                },
            },
        ])
        .toArray();

    const totalUsers =
        statistics?.totalUsers || 0;

    const activeUsers =
        statistics?.activeUsers || 0;

    return {
        totalUsers,

        buyers: statistics?.buyers || 0,

        sellers: statistics?.sellers || 0,

        admins: statistics?.admins || 0,

        activeUsers,

        inactiveUsers:
            totalUsers - activeUsers,
    };
};

export const listAdminUsers = async (
    db,
    query
) => {
    const {
        search,
        role,
        status,
        page,
        pageSize,
    } = query;

    const collection = db.collection(
        USER_COLLECTION
    );

    const filter = {};

    // Search users by name or email.

    if (search) {
        const pattern = new RegExp(
            escapeSearch(search),
            "i"
        );

        filter.$or = [
            { name: pattern },
            { email: pattern },
        ];
    }

    // Filter users by role.

    if (role !== "all") {
        filter.role = role;
    }

    // Filter users by account status.

    if (
        status === ACCOUNT_STATUS.ACTIVE ||
        status === ACCOUNT_STATUS.BLOCKED
    ) {
        filter.accountStatus = status;
    }
    if (status === "inactive") {
        filter.accountStatus = {
            $ne: "active",
        };
    }

    const [total, statistics] =
        await Promise.all([
            collection.countDocuments(filter),

            getUserStatistics(db),
        ]);

    const totalPages = Math.ceil(
        total / pageSize
    );

    const currentPage = Math.min(
        page,
        Math.max(1, totalPages)
    );

    const records = await collection
        .find(
            filter,
            {
                projection: userProjection,
            }
        )
        .sort({
            createdAt: -1,
            _id: -1,
        })
        .skip(
            (currentPage - 1) * pageSize
        )
        .limit(pageSize)
        .toArray();

    const users = records.map((user) => ({
        id: user._id.toString(),

        name: user.name || "Unnamed user",

        email: user.email || "",

        image: user.image || "",

        role: user.role || "unknown",

        accountStatus:
            user.accountStatus || "unknown",

        emailVerified:
            Boolean(user.emailVerified),

        createdAt: user.createdAt,

        updatedAt: user.updatedAt,
    }));

    return {
        users,

        statistics,

        pagination: {
            total,

            page: currentPage,

            pageSize,

            totalPages,
        },
    };
};

const STATUS_EVENT_COLLECTION =
    "adminUserStatusEvents";

const ROLE_EVENT_COLLECTION =
    "adminUserRoleEvents";

const MANAGEMENT_LOCK_ID =
    "admin-user-management-lock";

export const ensureAdminUserIndexes = async (db) => {
    await db
        .collection(STATUS_EVENT_COLLECTION)
        .createIndex({
            targetUserId: 1,
            createdAt: -1,
        });

    await db
        .collection(ROLE_EVENT_COLLECTION)
        .createIndex({
            targetUserId: 1,
            createdAt: -1,
        });

    await db
        .collection(ROLE_EVENT_COLLECTION)
        .updateOne(
            {
                _id: MANAGEMENT_LOCK_ID,
            },
            {
                $setOnInsert: {
                    type: "management-lock",
                    revision: 0,
                },
            },
            {
                upsert: true,
            }
        );
};

// Serialize administrator account changes.

export const lockAdminUserManagement = async (
    db,
    session
) => {
    const result = await db
        .collection(ROLE_EVENT_COLLECTION)
        .updateOne(
            {
                _id: MANAGEMENT_LOCK_ID,
                type: "management-lock",
            },
            {
                $inc: {
                    revision: 1,
                },
            },
            {
                session,
            }
        );

    if (result.matchedCount !== 1) {
        throw createApiError(
            503,
            "User management is temporarily unavailable."
        );
    }
};

const getUserIdCandidates = (id) => {
    if (
        typeof id !== "string" ||
        !id.trim() ||
        id.length > 128
    ) {
        throw createApiError(
            400,
            "Invalid user ID."
        );
    }

    if (/^[a-fA-F0-9]{24}$/.test(id)) {
        return [
            new ObjectId(id),
            id,
        ];
    }

    return [id];
};

const getManagedUser = async (
    db,
    administratorId,
    userId,
    session
) => {
    const administrator =
        await findAuthUserById(
            db,
            administratorId,
            session
        );

    if (
        !isActiveAccount(administrator) ||
        administrator.role !== USER_ROLES.ADMIN
    ) {
        throw createApiError(
            403,
            "Administrator access is required."
        );
    }

    const users = await db
        .collection(USER_COLLECTION)
        .find(
            {
                _id: {
                    $in: getUserIdCandidates(userId),
                },
            },
            {
                session,
                projection: userProjection,
            }
        )
        .limit(2)
        .toArray();

    if (users.length === 0) {
        throw createApiError(
            404,
            "User account not found."
        );
    }

    if (users.length !== 1) {
        throw createApiError(
            409,
            "Unable to identify a unique user account."
        );
    }

    const target = users[0];

    if (target._id.toString() === administratorId) {
        throw createApiError(
            403,
            "You cannot modify your own role or account status."
        );
    }

    if (
        !Object.values(USER_ROLES).includes(
            target.role
        )
    ) {
        throw createApiError(
            409,
            "The current user role is unsupported."
        );
    }

    return target;
};

// Protect the last active administrator.

const ensureOtherActiveAdmin = async (
    db,
    target,
    session
) => {
    if (
        target.role !== USER_ROLES.ADMIN ||
        target.accountStatus !== ACCOUNT_STATUS.ACTIVE
    ) {
        return;
    }

    const otherAdmin = await db
        .collection(USER_COLLECTION)
        .findOne(
            {
                _id: {
                    $ne: target._id,
                },

                role: USER_ROLES.ADMIN,

                accountStatus: ACCOUNT_STATUS.ACTIVE,
            },
            {
                session,

                projection: {
                    _id: 1,
                },
            }
        );

    if (!otherAdmin) {
        throw createApiError(
            409,
            "The last active administrator cannot be blocked or demoted."
        );
    }
};

// Revoke all existing sessions of the affected user.

const revokeUserSessions = async (
    db,
    userId,
    session
) => {
    const result = await db
        .collection("session")
        .deleteMany(
            {
                userId: {
                    $in: getUserIdCandidates(userId),
                },
            },
            {
                session,
            }
        );

    return result.deletedCount;
};

// Preserve access to existing commercial records.

const ensureRoleChangeEligibility = async (
    db,
    target,
    session
) => {
    const ids = getUserIdCandidates(
        target._id.toString()
    );

    const options = {
        session,

        projection: {
            _id: 1,
        },
    };

    if (target.role === USER_ROLES.BUYER) {
        const order = await db
            .collection("orders")
            .findOne(
                {
                    buyerId: {
                        $in: ids,
                    },
                },
                options
            );

        const review = await db
            .collection("reviews")
            .findOne(
                {
                    buyerId: {
                        $in: ids,
                    },
                },
                options
            );

        if (order || review) {
            throw createApiError(
                409,
                "This Buyer has purchase or review history. Changing the role could remove access to existing records."
            );
        }
    }

    if (target.role === USER_ROLES.SELLER) {
        const product = await db
            .collection("products")
            .findOne(
                {
                    sellerId: {
                        $in: ids,
                    },
                },
                options
            );

        const sale = await db
            .collection("orders")
            .findOne(
                {
                    $or: [
                        {
                            "items.sellerId": {
                                $in: ids,
                            },
                        },
                        {
                            sellerId: {
                                $in: ids,
                            },
                        },
                    ],
                },
                options
            );

        const review = await db
            .collection("reviews")
            .findOne(
                {
                    sellerId: {
                        $in: ids,
                    },
                },
                options
            );

        if (product || sale || review) {
            throw createApiError(
                409,
                "This Seller has existing products, sales or review records. Changing the role could remove access to those records."
            );
        }
    }
};

// Shared role change operation.
// Call only from an authorized management transaction.

export const changeUserRoleInSession = async (
    db,
    administratorId,
    target,
    newRole,
    session
) => {
    if (
        !Object.values(USER_ROLES).includes(newRole) ||
        !Object.values(USER_ROLES).includes(target.role)
    ) {
        throw createApiError(
            400,
            "Invalid user role."
        );
    }

    const targetUserId =
        target._id.toString();

    if (targetUserId === administratorId) {
        throw createApiError(
            403,
            "You cannot change your own role."
        );
    }

    if (
        target.accountStatus !== ACCOUNT_STATUS.ACTIVE
    ) {
        throw createApiError(
            409,
            "Reactivate this account before changing its role."
        );
    }

    const previousRole = target.role;

    if (previousRole === newRole) {
        return {
            changed: false,

            user: {
                id: targetUserId,
                role: previousRole,
                accountStatus: target.accountStatus,
            },

            revokedSessions: 0,
        };
    }

    await ensureOtherActiveAdmin(
        db,
        target,
        session
    );

    await ensureRoleChangeEligibility(
        db,
        target,
        session
    );

    const now = new Date();

    const result = await db
        .collection(USER_COLLECTION)
        .updateOne(
            {
                _id: target._id,

                role: previousRole,

                accountStatus: ACCOUNT_STATUS.ACTIVE,
            },
            {
                $set: {
                    role: newRole,
                    updatedAt: now,
                },
            },
            {
                session,
            }
        );

    if (result.modifiedCount !== 1) {
        throw createApiError(
            409,
            "The account has changed. Please try again."
        );
    }

    const revokedSessions =
        await revokeUserSessions(
            db,
            targetUserId,
            session
        );

    await db
        .collection(ROLE_EVENT_COLLECTION)
        .insertOne(
            {
                type: "role-change",

                administratorId,

                targetUserId,

                previousRole,

                newRole,

                revokedSessions,

                createdAt: now,
            },
            {
                session,
            }
        );

    return {
        changed: true,

        user: {
            id: targetUserId,
            role: newRole,
            accountStatus: target.accountStatus,
        },

        revokedSessions,
    };
};

// Administrator role management.

export const updateAdminUserRole = async (
    db,
    administratorId,
    userId,
    body
) => {
    const newRole = body?.role;

    if (
        !Object.values(USER_ROLES).includes(newRole)
    ) {
        throw createApiError(
            400,
            "Invalid user role."
        );
    }

    getUserIdCandidates(userId);

    return db.client.withSession(
        async (session) => {
            return session.withTransaction(
                async () => {
                    await lockAdminUserManagement(
                        db,
                        session
                    );

                    const target = await getManagedUser(
                        db,
                        administratorId,
                        userId,
                        session
                    );

                    if (
                        body.expectedRole !== undefined &&
                        body.expectedRole !== target.role
                    ) {
                        throw createApiError(
                            409,
                            "The user's role has changed. Please refresh."
                        );
                    }

                    // Seller permissions require a valid
                    // seller application.

                    if (
                        newRole === USER_ROLES.SELLER &&
                        target.role !== newRole
                    ) {
                        const applications = db.collection(
                            SELLER_APPLICATION_COLLECTION
                        );

                        const application =
                            await applications.findOne(
                                {
                                    userId: target._id.toString(),
                                },
                                {
                                    session,
                                }
                            );

                        if (
                            !application ||
                            ![
                                APPLICATION_STATUS.PENDING,
                                APPLICATION_STATUS.APPROVED,
                            ].includes(application.status)
                        ) {
                            throw createApiError(
                                409,
                                "A pending or approved seller application is required."
                            );
                        }

                        if (
                            application.status ===
                            APPLICATION_STATUS.PENDING
                        ) {
                            if (
                                target.role !== USER_ROLES.BUYER
                            ) {
                                throw createApiError(
                                    409,
                                    "Only an active Buyer can receive initial seller application approval."
                                );
                            }

                            const now = new Date();

                            const approved =
                                await applications.updateOne(
                                    {
                                        _id: application._id,

                                        status:
                                            APPLICATION_STATUS.PENDING,
                                    },
                                    {
                                        $set: {
                                            status:
                                                APPLICATION_STATUS.APPROVED,

                                            rejectionReason: "",

                                            reviewedBy:
                                                administratorId,

                                            reviewedAt: now,

                                            updatedAt: now,
                                        },
                                    },
                                    {
                                        session,
                                    }
                                );

                            if (
                                approved.modifiedCount !== 1
                            ) {
                                throw createApiError(
                                    409,
                                    "The seller application has changed."
                                );
                            }
                        }
                    }

                    return changeUserRoleInSession(
                        db,
                        administratorId,
                        target,
                        newRole,
                        session
                    );
                }
            );
        }
    );
};

// Administrator account status management.

export const updateAdminUserStatus = async (
    db,
    administratorId,
    userId,
    body
) => {
    const accountStatus = body?.accountStatus;

    if (
        ![
            ACCOUNT_STATUS.ACTIVE,
            ACCOUNT_STATUS.BLOCKED,
        ].includes(accountStatus)
    ) {
        throw createApiError(
            400,
            "Invalid account status."
        );
    }

    getUserIdCandidates(userId);

    return db.client.withSession(
        async (session) => {
            return session.withTransaction(
                async () => {
                    await lockAdminUserManagement(
                        db,
                        session
                    );

                    const target = await getManagedUser(
                        db,
                        administratorId,
                        userId,
                        session
                    );

                    const targetUserId =
                        target._id.toString();

                    const previousStatus =
                        target.accountStatus;

                    if (
                        ![
                            ACCOUNT_STATUS.ACTIVE,
                            ACCOUNT_STATUS.BLOCKED,
                        ].includes(previousStatus)
                    ) {
                        throw createApiError(
                            409,
                            "The current account status is unsupported."
                        );
                    }

                    if (previousStatus === accountStatus) {
                        return {
                            changed: false,

                            user: {
                                id: targetUserId,
                                role: target.role,
                                accountStatus,
                            },

                            revokedSessions: 0,
                        };
                    }

                    if (
                        accountStatus === ACCOUNT_STATUS.BLOCKED
                    ) {
                        await ensureOtherActiveAdmin(
                            db,
                            target,
                            session
                        );
                    }

                    const now = new Date();

                    const result = await db
                        .collection(USER_COLLECTION)
                        .updateOne(
                            {
                                _id: target._id,

                                role: target.role,

                                accountStatus: previousStatus,
                            },
                            {
                                $set: {
                                    accountStatus,
                                    updatedAt: now,
                                },
                            },
                            {
                                session,
                            }
                        );

                    if (result.modifiedCount !== 1) {
                        throw createApiError(
                            409,
                            "The account has changed. Please try again."
                        );
                    }

                    const revokedSessions =
                        await revokeUserSessions(
                            db,
                            targetUserId,
                            session
                        );

                    await db
                        .collection(STATUS_EVENT_COLLECTION)
                        .insertOne(
                            {
                                administratorId,

                                targetUserId,

                                targetRole: target.role,

                                previousStatus,

                                newStatus: accountStatus,

                                revokedSessions,

                                createdAt: now,
                            },
                            {
                                session,
                            }
                        );

                    return {
                        changed: true,

                        user: {
                            id: targetUserId,
                            role: target.role,
                            accountStatus,
                        },

                        revokedSessions,
                    };
                }
            );
        }
    );
};