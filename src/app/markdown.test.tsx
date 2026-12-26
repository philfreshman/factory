// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { App } from "@/app/app";
import { fixture } from "../../model/fixture";

afterEach(cleanup);

it("shows the text of an image instead of loading it from another host", () => {
    const definitions = fixture.definitions.map((definition) => ({
        ...definition,
        body: "![A picture](https://example.com/a.png)\n",
    }));
    window.location.hash = "#/agents/builder";
    render(<App factory={{ ...fixture, definitions }} />);
    expect(screen.getByText("A picture")).toBeTruthy();
    expect(document.querySelector("img")).toBeNull();
});
