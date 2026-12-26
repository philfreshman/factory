import { expect, it } from "vitest";
import { parseDiff } from "@/lib/diff";

const DIFF = `diff --git a/a b/c.md b/a b/c.md
index 1..2 100644
--- a/a b/c.md
+++ b/a b/c.md
@@ -1,2 +1,2 @@ # Title
 same
--- was a list
+++ is a list
\\ No newline at end of file
diff --git a/new.md b/new.md
new file mode 100644
index 0..1
--- /dev/null
+++ b/new.md
@@ -0,0 +1 @@
+New
diff --git a/empty.md b/empty.md
new file mode 100644
index 0..0
diff --git a/old.png b/old.png
deleted file mode 100644
index 1..0
Binary files a/old.png and /dev/null differ
`;

it("reads each file with what happened to it", () => {
    expect(parseDiff(DIFF).map(({ path, change }) => [path, change])).toEqual([
        ["a b/c.md", "changed"],
        ["new.md", "new"],
        ["empty.md", "new"],
        ["old.png", "deleted"],
    ]);
});

it("doesn't take changed lines for a header", () => {
    expect(parseDiff(DIFF)[0]?.lines).toEqual([
        { kind: "place", text: "@@ -1,2 +1,2 @@ # Title" },
        { kind: "same", text: " same" },
        { kind: "removed", text: "--- was a list" },
        { kind: "added", text: "+++ is a list" },
        { kind: "same", text: "\\ No newline at end of file" },
    ]);
});

it("says so when a file isn't text", () => {
    expect(parseDiff(DIFF)[3]?.lines.map(({ text }) => text)).toEqual([
        "Binary files a/old.png and /dev/null differ",
    ]);
});

it("has no files without a diff", () => {
    expect(parseDiff("")).toEqual([]);
});
