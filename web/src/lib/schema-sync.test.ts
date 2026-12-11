import { describe, expect, it } from "vitest";
import webSchema from "./schema.ts?raw";
import workerSchema from "../../../worker/src/schema.ts?raw";

// The Worker and the frontend validate with the same Zod schema. The two copies must stay identical.
describe("schema copies", () => {
  it("web/src/lib/schema.ts is identical to worker/src/schema.ts", () => {
    expect(workerSchema.length).toBeGreaterThan(0);
    expect(webSchema).toBe(workerSchema);
  });
});
