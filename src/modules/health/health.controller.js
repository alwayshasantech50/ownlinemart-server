export const createHealthController = (healthService) => {
    const getHealth = async (_req, res) => {
        const result = await healthService.getHealth();

        res.set("Cache-Control", "no-store");

        res.status(200).json(result);
    };

    return {
        getHealth,
    };
};