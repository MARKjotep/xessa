import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { COLOR_SCHEMES, type ColorScheme, VIEWPORTS } from "../harness/scenarios";
import { expect, open, readComputed, readStyle, skipBrowserIfMissing, test } from "./support";

skipBrowserIfMissing();

const WHITE = "rgb(255, 255, 255)";
const DARK_BACKGROUND = "rgb(24, 24, 24)";
const XL_DARK_BACKGROUND = "rgb(16, 16, 16)";

function expectedCombinedBackground(width: number, scheme: ColorScheme): string {
  if (scheme === "light") return WHITE;
  return width >= 1280 ? XL_DARK_BACKGROUND : DARK_BACKGROUND;
}

test.describe("color scheme and combined conditions", () => {
  test("runtime-token property shorthand overrides only its selector", async ({ page }) => {
    await open(page, "runtime-local-property", "pretty", { width: 320, scheme: "light" });
    const local = await readComputed(page, "local", ["color"], ["--ui-canvas"]);
    const sibling = await readComputed(page, "sibling", ["color"], ["--ui-canvas"]);

    expect(local.color).toBe("rgb(102, 51, 153)");
    expect(local["--ui-canvas"]?.trim()).toBe("rebeccapurple");
    expect(sibling.color).toBe("rgb(17, 34, 51)");
    expect(sibling["--ui-canvas"]?.trim()).toBe("#112233");
  });

  test("@dark applies at every width; @xl+dark only at >=1280 AND dark", async ({ page }) => {
    for (const width of VIEWPORTS) {
      for (const scheme of COLOR_SCHEMES) {
        await open(page, "combined", "pretty", { width, scheme });
        const background = await readStyle(page, "card", "background-color");
        expect(background, `combined background at ${width}px in ${scheme}`).toBe(
          expectedCombinedBackground(width, scheme),
        );
      }
    }
  });

  test("runtime custom property flips color in light and dark", async ({ page }) => {
    const cases = [
      { scheme: "light", color: "rgb(37, 99, 235)", custom: "#2563eb" },
      { scheme: "dark", color: "rgb(96, 165, 250)", custom: "#60a5fa" },
    ] as const;

    for (const width of [320, 1280] as const) {
      for (const entry of cases) {
        await open(page, "runtime", "pretty", { width, scheme: entry.scheme });
        const values = await readComputed(
          page,
          "card",
          ["color", "background-color"],
          ["--ui-primary"],
        );
        expect(values.color, `runtime color at ${width}px in ${entry.scheme}`).toBe(entry.color);
        expect(values["background-color"]).toBe(WHITE);
        expect(values["--ui-primary"], `--ui-primary at ${width}px in ${entry.scheme}`).toBe(
          entry.custom,
        );

        const rootCustom = await page.evaluate(() =>
          getComputedStyle(document.documentElement).getPropertyValue("--ui-primary"),
        );
        expect(rootCustom, `root --ui-primary in ${entry.scheme}`).toBe(entry.custom);
      }
    }
  });

  test("built portfolio selection uses root bindings and follows system in Auto", async ({
    page,
  }) => {
    const portfolio = pathToFileURL(resolve(process.cwd(), "examples/portfolio/index.html")).href;
    await page.goto(portfolio);
    await page.evaluate(() => localStorage.removeItem("pf-theme"));
    await page.reload();

    const colors = async () =>
      page.evaluate(() => {
        const root = document.documentElement;
        const body = document.body;
        const header = document.querySelector(".pf-site-header");
        const portrait = document.querySelector(".pf-portrait-card");
        if (!header) throw new Error("portfolio header missing");
        if (!portrait) throw new Error("portfolio portrait missing");
        return {
          theme: root.dataset.theme ?? null,
          rootCanvas: getComputedStyle(root).getPropertyValue("--pf-canvas").trim(),
          bodyCanvas: getComputedStyle(body).getPropertyValue("--pf-canvas").trim(),
          background: getComputedStyle(body).backgroundColor,
          colorScheme: getComputedStyle(root).colorScheme,
          shadow: getComputedStyle(portrait).boxShadow,
          inline: root.getAttribute("style"),
          headerCanvas: getComputedStyle(header).getPropertyValue("--pf-canvas").trim(),
        };
      });

    const mediaShadows: string[] = [];
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      const automatic = await colors();
      expect(automatic.theme).toBeNull();
      expect(automatic.colorScheme).toBe(scheme);
      expect(automatic.background).toBe(
        scheme === "light" ? "rgb(242, 239, 230)" : "rgb(12, 17, 15)",
      );
      expect(automatic.rootCanvas).toBe(automatic.bodyCanvas);
      expect(automatic.headerCanvas).toBe(automatic.rootCanvas);
      expect(automatic.inline).toBeNull();
      mediaShadows.push(automatic.shadow);

      await page.getByRole("button", { name: "Light" }).click();
      const light = await colors();
      expect(light).toMatchObject({
        theme: "light",
        background: "rgb(242, 239, 230)",
        colorScheme: "light",
        inline: null,
      });
      expect(await page.evaluate(() => localStorage.getItem("pf-theme"))).toBe("light");
      expect(await page.getByRole("button", { name: "Light" }).getAttribute("aria-pressed")).toBe(
        "true",
      );
      await page.getByRole("button", { name: "Dark" }).click();
      expect(await colors()).toMatchObject({
        theme: "dark",
        background: "rgb(12, 17, 15)",
        colorScheme: "dark",
        inline: null,
      });
      expect(await page.evaluate(() => localStorage.getItem("pf-theme"))).toBe("dark");
      await page.getByRole("button", { name: "Auto" }).click();
      expect(await colors()).toMatchObject({
        theme: null,
        background: scheme === "light" ? "rgb(242, 239, 230)" : "rgb(12, 17, 15)",
        colorScheme: scheme,
      });
      expect(await page.evaluate(() => localStorage.getItem("pf-theme"))).toBe("auto");
      expect(await page.getByRole("button", { name: "Auto" }).getAttribute("aria-pressed")).toBe(
        "true",
      );
    }

    expect(mediaShadows[0]).not.toBe(mediaShadows[1]);

    await page.evaluate(() => {
      document.documentElement.dataset.theme = "unexpected";
    });
    await page.emulateMedia({ colorScheme: "dark" });
    expect(await colors()).toMatchObject({
      theme: "unexpected",
      background: "rgb(12, 17, 15)",
      colorScheme: "dark",
    });

    const rootCanvas = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue("--pf-canvas").trim(),
    );
    await page.addStyleTag({ content: ".pf-site-header { --pf-canvas: rebeccapurple; }" });
    const scoped = await page.evaluate(() => ({
      header: getComputedStyle(document.querySelector(".pf-site-header") as Element)
        .getPropertyValue("--pf-canvas")
        .trim(),
      sibling: getComputedStyle(document.body).getPropertyValue("--pf-canvas").trim(),
    }));
    expect(scoped.header).toBe("rebeccapurple");
    expect(scoped.sibling).toBe(rootCanvas);
  });
});
