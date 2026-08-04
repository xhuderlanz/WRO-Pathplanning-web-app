import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        environment: "node",
        include: ["src/**/*.test.js", "src/**/*.vitest.test.js"],
        exclude: [
            // Legacy standalone script that duplicates logic (kept for reference)
            "src/wro-planner/domain/pathCalculator.test.js",
        ],
    },
});
