# OwnlineMart Server

The Express.js backend for OwnlineMart, a multi-vendor digital
product marketplace.

## Technologies

- Node.js
- Express.js
- MongoDB
- JavaScript

## Development

npm install
npm run dev

Create a .env file using .env.example as the configuration template.

## Authentication and Authorization

OwnlineMart uses Better Auth with the native MongoDB adapter
for email/password authentication and Google OAuth.

Authentication requests pass through a same-origin Next.js
rewrite before reaching the Express authentication server.

Protected Express APIs require a short-lived JWT issued
by the Better Auth JWT plugin.

### JWT Verification

The verifyToken middleware verifies:

- JWT signature using Better Auth public verification keys.
- Signing algorithm.
- Issuer and audience.
- Token expiration.
- Authenticated user identity.
- Active Better Auth session.
- Current account status in MongoDB.

The server does not trust client-supplied roles or user IDs.

### Role-Based Access Control

OwnlineMart supports exactly three roles:

- Buyer
- Seller
- Admin

Reusable verifyBuyer, verifySeller and verifyAdmin
middleware enforce role-specific API access.

All newly registered users receive the Buyer role by default.

Blocked accounts cannot obtain new login sessions or access
protected marketplace APIs.

Resource-specific ownership checks are enforced within
the relevant feature modules as those features are implemented.

The marketplace uses a feature-based modular architecture
with separate routes, controllers, services, validation
and reusable middleware.