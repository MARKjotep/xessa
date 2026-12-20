import { afterEach, describe, expect, test } from "bun:test";
import { join } from "node:path";
import {
  cleanup,
  createProject,
  exists,
  parseJson,
  readText,
  runCli,
  writeText,
} from "./cli-helpers.ts";

const projects: string[] = [];
afterEach(async () => Promise.all(projects.splice(0).map(cleanup)));

async function project(): Promise<string> {
  const root = await createProject("basic");
  projects.push(root);
  return root;
}

type Status = "new" | "unchanged" | "replacement" | "modified" | "unowned";
type Output = { kind: string; path: string; written: boolean; status?: Status; owner?: string };
type Report = {
  entries: Array<{ outputs: Output[] }>;
  dryRun: boolean;
  success: boolean;
  exitCode: number;
  errors: string[];
};
const outputs = (report: Report) => report.entries.flatMap((entry) => entry.outputs);

describe("build output status and no-clobber", () => {
  test("reports new outputs in preview without changing artifacts or manifest", async () => {
    const root = await project();
    const preview = runCli(["build", "--dry-run", "--output-status", "--json"], root);
    expect(preview.status).toBe(0);
    const report = parseJson<Report>(preview.stdout);
    expect(outputs(report).map((item) => item.status)).toEqual(Array(6).fill("new"));
    expect(outputs(report).every((item) => !item.written)).toBe(true);
    expect(await exists(join(root, "generated"))).toBe(false);
    expect(await exists(join(root, ".cssx-manifest.json"))).toBe(false);
  });

  test("allows safe replacement after a source change", async () => {
    const root = await project();
    expect(runCli(["build"], root).status).toBe(0);
    let report = parseJson<Report>(
      runCli(["build", "--dry-run", "--output-status", "--json"], root).stdout,
    );
    expect(outputs(report).every((item) => item.status === "unchanged")).toBe(true);

    const source = join(root, "src/button.cssx");
    await writeText(source, `${await readText(source)}\n.button { color: purple; }\n`);
    report = parseJson<Report>(
      runCli(["build", "--dry-run", "--output-status", "--json"], root).stdout,
    );
    expect(outputs(report).some((item) => item.status === "replacement")).toBe(true);
    expect(runCli(["build", "--no-clobber"], root).status).toBe(0);
    expect(await readText(join(root, "generated/styles/button.css"))).toContain("purple");
  }, 15_000);

  test("rejects an unowned map even when its bytes match the plan", async () => {
    const root = await project();
    expect(runCli(["build"], root).status).toBe(0);
    const map = join(root, "generated/maps/button.map.js");
    const generatedMap = await readText(map);

    const manifest = join(root, ".cssx-manifest.json");
    const data = JSON.parse((await readText(manifest)) ?? "{}");
    data.files = data.files.filter(
      (record: { path: string }) => record.path !== "generated/maps/button.map.js",
    );
    await writeText(manifest, `${JSON.stringify(data, null, 2)}\n`);
    const report = parseJson<Report>(
      runCli(["build", "--dry-run", "--output-status", "--json"], root).stdout,
    );
    expect(outputs(report).find((item) => item.path.endsWith("button.map.js"))?.status).toBe(
      "unowned",
    );
    expect(runCli(["build", "--no-clobber"], root).status).toBe(1);
    expect(await readText(map)).toBe(generatedMap);
  });

  test("guard preserves a different owner's output and skips temporary cleanup", async () => {
    const root = await project();
    expect(runCli(["build", "--output-status"], root).status).toBe(0);
    const manifest = join(root, ".cssx-manifest.json");
    const previous = (await readText(manifest)) ?? "";
    const changed = previous.replaceAll("src/card.cssx", "src/former.cssx");
    await writeText(manifest, changed);
    const temporary = join(root, ".card.css.123.1.cssx-tmp");
    await writeText(temporary, "pending");
    for (const flags of [["--dry-run"], []]) {
      const result = runCli(["build", "--no-clobber", "--json", ...flags], root);
      expect(result.status).toBe(1);
      const report = parseJson<Report>(result.stdout);
      const card = outputs(report).find((item) => item.path.endsWith("card.css"));
      expect(card?.status).toBe("unowned");
      expect(card?.owner).toBe("src/former.cssx");
      expect(await readText(manifest)).toBe(changed);
      expect(await readText(temporary)).toBe("pending");
    }
  });

  test("no-clobber rejects conflicts atomically and allows safe regeneration", async () => {
    const root = await project();
    expect(runCli(["build"], root).status).toBe(0);
    const path = join(root, "generated/styles/button.css");
    await writeText(path, "edited output\n");
    const before = await readText(join(root, ".cssx-manifest.json"));
    const preview = runCli(["build", "--dry-run", "--output-status", "--json"], root);
    expect(preview.status).toBe(0);
    const edited = outputs(parseJson<Report>(preview.stdout)).find((item) =>
      item.path.endsWith("button.css"),
    );
    expect(edited?.status).toBe("modified");
    expect(edited?.owner).toBe("src/button.cssx");
    expect(await readText(path)).toBe("edited output\n");
    expect(await readText(join(root, ".cssx-manifest.json"))).toBe(before);
    const blocked = runCli(["build", "--no-clobber", "--json"], root);
    expect(blocked.status).toBe(1);
    const report = parseJson<Report>(blocked.stdout);
    expect(report.errors.join(" ")).toContain("generated/styles/button.css");
    expect(await readText(path)).toBe("edited output\n");
    expect(await readText(join(root, ".cssx-manifest.json"))).toBe(before);

    expect(report.errors.join(" ")).toContain("src/button.cssx");
    expect(outputs(report).every((item) => !item.written)).toBe(true);
    expect(runCli(["build"], root).status).toBe(0);
    expect(runCli(["build", "--no-clobber"], root).status).toBe(0);
  }, 15_000);

  test("guard is atomic across entries when a later map conflicts", async () => {
    const root = await project();
    expect(runCli(["build"], root).status).toBe(0);
    const buttonCss = join(root, "generated/styles/button.css");
    const originalButtonCss = await readText(buttonCss);
    const buttonSource = join(root, "src/button.cssx");
    await writeText(buttonSource, `${await readText(buttonSource)}\n.button { color: purple; }\n`);
    const cardMap = join(root, "generated/maps/card.map.js");
    await writeText(cardMap, "changed map\n");
    const manifestBefore = await readText(join(root, ".cssx-manifest.json"));
    expect(runCli(["build", "--no-clobber"], root).status).toBe(1);
    expect(await readText(buttonCss)).toBe(originalButtonCss);
    expect(await readText(cardMap)).toBe("changed map\n");
    expect(await readText(join(root, ".cssx-manifest.json"))).toBe(manifestBefore);

    expect(runCli(["clean"], root).status).toBe(0);
    expect(await readText(cardMap)).toBe("changed map\n");
  });

  test("rejects invalid output status flags and values", async () => {
    const root = await project();
    expect(runCli(["build", "--output-status=bad"], root).status).toBe(2);
    expect(runCli(["check", "--output-status"], root).status).toBe(2);
    expect(runCli(["clean", "--no-clobber"], root).status).toBe(2);
  });
});
