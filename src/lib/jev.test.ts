import { describe, expect, it } from "vitest";
import { withJev } from "@/lib/jev";
import { fixture } from "../../model/fixture";

const stageOf = (id: string, factory = withJev(fixture, true)) =>
    factory.stages.find((stage) => stage.id === id);

describe("the factory with Jev", () => {
    it("is the same one while the switch is off", () => {
        expect(withJev(fixture, false)).toBe(fixture);
    });

    it("adds each text to the end of the one that is there", () => {
        expect(withJev(fixture, true).description).toBe(
            "A sample factory. Jev looks at everything.",
        );
        expect(stageOf("build")?.summary).toBe("Builds it. Jev checks the report.");
    });

    it("leaves a stage without a text as it is", () => {
        expect(stageOf("check")).toBe(stageOf("check", fixture));
    });
});
