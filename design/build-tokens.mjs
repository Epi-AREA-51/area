// Generates the clients' design tokens from design/tokens.json:
//   mobile/lib/theme/tokens.g.dart   Flutter constants
//   web/src/tokens.css               CSS variables, @font-face rules and title utilities
// and copies the mobile app's fonts into mobile/assets/fonts: Flutter only
// bundles files inside its package. The web reads design/fonts directly.
// Run from anywhere: node design/build-tokens.mjs
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tokens = JSON.parse(readFileSync(join(root, "design/tokens.json"), "utf8"));

const tokensOf = (group) => Object.entries(group).filter(([key]) => !key.startsWith("$"));

function resolve(value) {
  const ref = typeof value === "string" && value.match(/^\{(.+)\}$/);
  if (!ref) return value;
  const token = ref[1].split(".").reduce((node, key) => node?.[key], tokens);
  if (!token) throw new Error(`Unknown token reference ${value}`);
  return resolve(token.$value);
}

const camel = (name) => name.replace(/-(\w)/g, (_, c) => c.toUpperCase());
const px = (value) => Number(String(resolve(value)).replace(/px$/, ""));
const hex = (value) => resolve(value).toUpperCase();

// A token without a platform list is for every client.
const isFor = (platform) => ([, t]) => t.$extensions?.area?.platforms?.includes(platform) ?? true;

const light = tokensOf(tokens.color.light);
const dark = Object.fromEntries(tokensOf(tokens.color.dark));
for (const [name] of light) if (!dark[name]) throw new Error(`color.dark.${name} is missing`);
const darkInOrder = light.map(([name]) => [name, dark[name]]);
const fonts = tokensOf(tokens.font).map(([name, t]) => ({ name, family: t.$value, ...t.$extensions.area }));
const fontRef = (value) => value.match(/^\{font\.(.+)\}$/)[1];

// Mobile fonts, each with its OFL licence (Coiny-Regular.ttf -> Coiny-OFL.txt).
// The folder is emptied first, so a font dropped from mobile leaves the APK.
const mobileFonts = fonts.filter((f) => f.platforms.includes("mobile"));
const mobileFamilies = new Set(mobileFonts.map((f) => f.name));
const assets = join(root, "mobile/assets/fonts");
rmSync(assets, { recursive: true, force: true });
mkdirSync(assets, { recursive: true });
for (const f of mobileFonts) {
  for (const file of [f.file, `${f.file.split("-")[0]}-OFL.txt`]) {
    copyFileSync(join(root, "design/fonts", file), join(assets, file));
  }
}

// Flutter.
const palette = (entries) =>
  entries.map(([name, t]) => `    ${camel(name)}: Color(0xFF${hex(t.$value).slice(1)}),`).join("\n");

const mobileLight = light.filter(isFor("mobile"));
const mobileDark = darkInOrder.filter(isFor("mobile"));

const dart = `// GENERATED FILE, do not edit. Change design/tokens.json, then run
// \`node design/build-tokens.mjs\` from the repository root.

import 'package:flutter/painting.dart';

/// Semantic colours, one set per brightness. Names follow the web's CSS
/// variables in web/src/tokens.css.
final class AreaPalette {
  const AreaPalette({
${mobileLight.map(([name]) => `    required this.${camel(name)},`).join("\n")}
  });

${mobileLight.map(([name]) => `  final Color ${camel(name)};`).join("\n")}

  static const light = AreaPalette(
${palette(mobileLight)}
  );

  static const dark = AreaPalette(
${palette(mobileDark)}
  );
}

/// Spacing, in logical pixels.
abstract final class AreaSpace {
${tokensOf(tokens.space).map(([name, t]) => `  static const double s${name} = ${px(t.$value)};`).join("\n")}
}

/// Corner radii, in logical pixels. \`full\` makes a pill.
abstract final class AreaRadius {
${tokensOf(tokens.radius).map(([name, t]) => `  static const double ${name} = ${px(t.$value)};`).join("\n")}
}

/// Font families, declared under \`flutter: fonts:\` in pubspec.yaml.
abstract final class AreaFont {
${mobileFonts.map((f) => `  static const ${f.name} = '${f.family}';`).join("\n")}
}

/// Text styles, without colour: the theme adds it. Fredoka is a variable
/// font: Flutter needs the weight as a font variation too.
abstract final class AreaType {
${tokensOf(tokens.typography)
  .filter(([, t]) => mobileFamilies.has(fontRef(t.$value.fontFamily)))
  .map(([name, t]) => {
    const v = t.$value;
    return `  static const ${camel(name)} = TextStyle(
    fontFamily: AreaFont.${fontRef(v.fontFamily)},
    fontWeight: FontWeight.w${v.fontWeight},
    fontVariations: [FontVariation('wght', ${v.fontWeight})],
    fontSize: ${px(v.fontSize)},
    height: ${px(v.lineHeight)} / ${px(v.fontSize)},
  );`;
  })
  .join("\n\n")}
}
`;

// Web. Tailwind derives its radius scale from --radius, so only the card
// radius (lg) is exported; radius-full is Tailwind's rounded-full.
const cssColors = (entries) =>
  entries.map(([name, t]) => `  --${name}: ${hex(t.$value).toLowerCase()};`).join("\n");

// The title styles, as Tailwind utilities: type-display, type-h1, type-h2...
const titles = tokensOf(tokens.typography).filter(([, t]) => fontRef(t.$value.fontFamily) === "title");
const cssTitle = ([name, t]) => {
  const { fontSize, lineHeight } = { ...t.$value, ...t.$extensions?.area?.web };
  return `@utility type-${name} {
  font:
    ${t.$value.fontWeight} ${fontSize} / ${lineHeight} var(--font-title),
    var(--font-body),
    sans-serif;
  letter-spacing: 0;
  font-synthesis: none;
  text-wrap: balance;
}`;
};

const css = `/* GENERATED FILE, do not edit. Change design/tokens.json, then run
   \`node design/build-tokens.mjs\` from the repository root. */

${fonts
  .map(
    (f) => `@font-face {
  font-family: "${f.family}";
  src: url("../../design/fonts/${f.web?.file ?? f.file}") format("truetype");
  font-weight: ${f.weights[0] === f.weights[1] ? f.weights[0] : f.weights.join(" ")};
  font-display: swap;
}`,
  )
  .join("\n\n")}

:root {
${cssColors(light)}
${tokensOf(tokens.space)
  .map(([name, t]) => `  --space-${name}: ${resolve(t.$value)};`)
  .join("\n")}
  --radius: ${resolve(tokens.radius.lg.$value)};
${fonts.map((f) => `  --font-${f.name}: "${f.family}";`).join("\n")}
}

.dark {
${cssColors(darkInOrder)}
}

${titles.map(cssTitle).join("\n\n")}
`;

for (const [file, content] of [
  ["mobile/lib/theme/tokens.g.dart", dart],
  ["web/src/tokens.css", css],
]) {
  writeFileSync(join(root, file), content);
  console.log(`Wrote ${file}`);
}
