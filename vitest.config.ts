import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    testTimeout: 45000,
    hookTimeout: 45000,
    // Smoke tests hit the network + render service sequentially.
    fileParallelism: false,
  },
});
