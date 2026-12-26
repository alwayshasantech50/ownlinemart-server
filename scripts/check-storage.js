import "dotenv/config";

import { ObjectId } from "mongodb";

import {
    getStorageClient,
} from "../src/config/storage.js";

import {
    getStorageBuckets,
    createProductUploadTicket,
} from "../src/modules/storage/storage.service.js";

const checkStorage = async () => {
    const supabase = getStorageClient();

    const buckets = getStorageBuckets();

    const expectedBuckets = [
        {
            name: buckets.images,
            public: true,
        },
        {
            name: buckets.digital,
            public: false,
        },
    ];

    for (const expected of expectedBuckets) {
        const { data, error } =
            await supabase.storage.getBucket(
                expected.name
            );

        if (error || !data) {
            throw new Error(
                `Unable to find bucket: ${expected.name}`
            );
        }

        if (data.public !== expected.public) {
            throw new Error(
                `Incorrect access setting for ${expected.name}`
            );
        }

        console.log(
            `${expected.name}: configuration verified`
        );
    }

    // Create a valid empty ZIP archive for testing.
    const testFile = Buffer.alloc(22);

    testFile.writeUInt32LE(0x06054b50, 0);

    const ticket = await createProductUploadTicket({
        productId: new ObjectId().toString(),
        kind: "digital",
        contentType: "application/zip",
        size: testFile.length,
    });

    const bucket = supabase.storage.from(
        ticket.bucket
    );

    let uploaded = false;

    try {
        const { error: uploadError } =
            await bucket.uploadToSignedUrl(
                ticket.path,
                ticket.token,
                testFile,
                {
                    contentType: "application/zip",
                }
            );

        if (uploadError) {
            throw new Error(uploadError.message);
        }

        uploaded = true;

        console.log("Private ZIP upload successful");

        const { data: publicData } =
            bucket.getPublicUrl(ticket.path);

        const publicResponse = await fetch(
            publicData.publicUrl,
            {
                signal: AbortSignal.timeout(15000),
            }
        );

        if (
            ![400, 401, 403, 404].includes(
                publicResponse.status
            )
        ) {
            throw new Error(
                "Unable to confirm private file protection."
            );
        }

        console.log("Unauthenticated download denied");

        const { data, error } =
            await bucket.createSignedUrl(
                ticket.path,
                60,
                {
                    download: true,
                }
            );

        if (error || !data?.signedUrl) {
            throw new Error(
                "Unable to create signed download URL."
            );
        }

        const response = await fetch(data.signedUrl, {
            signal: AbortSignal.timeout(15000),
        });

        if (!response.ok) {
            throw new Error(
                "Signed download failed."
            );
        }

        const downloaded = Buffer.from(
            await response.arrayBuffer()
        );

        if (!downloaded.equals(testFile)) {
            throw new Error(
                "Downloaded file does not match original."
            );
        }

        console.log("Authorized signed download successful");
    } finally {
        if (uploaded) {
            const { error } = await bucket.remove([
                ticket.path,
            ]);

            if (error) {
                console.warn(
                    "Unable to remove temporary test file."
                );
            } else {
                console.log("Temporary test file removed");
            }
        }
    }
};

checkStorage().catch((error) => {
    console.error(
        "Storage check failed:",
        error.message
    );

    process.exitCode = 1;
});