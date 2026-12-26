import { createServer } from "node:http";

const PORT = 7001;

const SERVER_URL =
    "http://127.0.0.1:7000";

const MAX_BODY_SIZE = 32 * 1024;

const server = createServer(
    async (req, res) => {
        try {
            const url = new URL(
                req.url,
                "http://127.0.0.1:7001"
            );

            res.setHeader(
                "Cache-Control",
                "no-store"
            );

            if (
                req.method === "GET" &&
                url.pathname === "/health"
            ) {
                res.writeHead(200, {
                    "Content-Type":
                        "application/json",
                });

                res.end(
                    JSON.stringify({
                        success: true,
                        message:
                            "Payment callback relay is running.",
                    })
                );

                return;
            }

            const isCallback =
                /^\/api\/payments\/callback\/(success|fail|cancel)\/[a-fA-F0-9]{24}$/.test(
                    url.pathname
                );

            const isIPN =
                url.pathname ===
                "/api/payments/ipn";

            if (
                req.method !== "POST" ||
                (!isCallback && !isIPN)
            ) {
                res.writeHead(404);
                res.end("Not found.");
                return;
            }

            const contentType =
                req.headers["content-type"] || "";

            if (
                !contentType.startsWith(
                    "application/x-www-form-urlencoded"
                )
            ) {
                res.writeHead(415);
                res.end("Unsupported form type.");
                return;
            }

            const chunks = [];

            let size = 0;

            for await (const chunk of req) {
                size += chunk.length;

                if (size > MAX_BODY_SIZE) {
                    res.writeHead(413);
                    res.end("Request too large.");
                    return;
                }

                chunks.push(chunk);
            }

            const response = await fetch(
                `${SERVER_URL}${url.pathname}`,
                {
                    method: "POST",

                    headers: {
                        "Content-Type":
                            contentType,
                    },

                    body: Buffer.concat(chunks),

                    redirect: "manual",

                    signal:
                        AbortSignal.timeout(35000),
                }
            );

            const location =
                response.headers.get("location");

            if (
                response.status === 303 &&
                location
            ) {
                res.writeHead(303, {
                    Location: location,
                });

                res.end();

                return;
            }

            res.writeHead(
                response.status,
                {
                    "Content-Type":
                        "application/json",
                }
            );

            res.end(
                JSON.stringify({
                    success: response.ok,
                })
            );

        } catch {
            if (!res.headersSent) {
                res.writeHead(502);
            }

            res.end("Payment relay error.");
        }
    }
);

server.listen(
    PORT,
    "127.0.0.1",
    () => {
        console.log(
            `Payment relay running on http://127.0.0.1:${PORT}`
        );
    }
);