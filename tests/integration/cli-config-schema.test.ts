import { expect, test } from "bun:test";
import manifest from "../../packages/cli/package.json";
import { parseConfigDocument } from "../../packages/cli/src/config.ts";
import schema from "../../packages/cli/xessa.config.schema.json";

const schemaFile = "xessa.config.schema.json";
const path = "/xessa/xessa.config.json";
const configShape = {
  $schema: "./node_modules/@xessa/cli/xessa.config.schema.json",
  include: ["src/**/*.cssx"],
  exclude: ["dist"],
  output: {
    cssDir: "generated/styles",
    cssName: "main.css",
    mapDir: "generated/maps",
    mapName: "index.js",
    emitCss: true,
    emitMap: true,
    mapTypes: false,
    emitTypes: true,
    sourceMap: false,
    minify: true,
    mapInherit: true,
    importCss: false,
  },
  classes: { strategy: "prefix", prefix: "xx" },
  media: { md: "(min-width: 48rem)" },
  compiler: { strict: true, mediaGrouping: "safe" },
};

test("the package ships the schema and the CLI accepts its advertised keys", () => {
  expect(manifest.files).toContain(schemaFile);
  expect(manifest.exports[`./${schemaFile}`]).toBe(`./${schemaFile}`);
  expect(Object.keys(schema.properties)).toEqual(Object.keys(configShape));
  for (const key of ["output", "classes", "compiler"] as const) {
    expect(Object.keys(schema.properties[key].properties)).toEqual(Object.keys(configShape[key]));
    expect(Object.keys(schema.else.properties[key].properties)).toEqual(
      Object.keys(configShape[key]),
    );
  }
  expect(Object.keys(schema.else.properties)).toEqual(Object.keys(configShape));
  const parsed = parseConfigDocument(JSON.stringify(configShape), path);
  expect(parsed.errors).toEqual([]);
  expect(parsed.warnings).toEqual([]);
  expect(schema.properties.output.properties.mapTypes.default).toBe(false);
  expect(schema.properties.output.properties.emitTypes.deprecationMessage).toContain("mapTypes");
});

test("schema suggestions for naming and grouping match the parser enums", () => {
  for (const strategy of schema.properties.classes.properties.strategy.enum) {
    for (const mediaGrouping of schema.properties.compiler.properties.mediaGrouping.enum) {
      const text = JSON.stringify({ classes: { strategy }, compiler: { mediaGrouping } });
      expect(parseConfigDocument(text, path).errors).toEqual([]);
    }
  }
  const text = JSON.stringify({
    classes: { strategy: "nope" },
    compiler: { mediaGrouping: "nope" },
  });
  expect(parseConfigDocument(text, path).errors).toHaveLength(2);
});
