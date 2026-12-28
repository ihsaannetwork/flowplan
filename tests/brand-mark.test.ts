// The mark as a loading animation (#851, components/brand-mark.tsx,
// app/brand-mark.css): the shapes stay those of the mark (public/icon.svg,
// logoSvg), only classes are added; the animation lives in the stylesheet
// (no style attribute – strict CSP) and stops for "reduce motion".
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BrandMark } from "../components/brand-mark";
import { logoSvg } from "../lib/workspace-theme";

const render = (animation?: "flow" | "stack") => renderToStaticMarkup(createElement(BrandMark, { size: 56, animation }));
// The drawing: every shape with its attributes, without classes and the
// gradient's generated id.
function shapes(svg: string) {
  return [...svg.matchAll(/<(rect|path|g|stop|linearGradient|svg)\b([^>]*)>/g)].map(([, tag, attributes]) =>
    `${tag}${attributes.replace(/\/$/, "").replace(/ class="[^"]*"/g, "").replace(/url\(#[^)]*\)|id="[^"]*"/g, "ID")}`,
  );
}

test("the animated mark draws exactly the shapes of the still mark and of public/icon.svg", () => {
  const still = shapes(render());
  assert.equal(still.length, 7);
  for (const animation of ["flow", "stack"] as const) assert.deepEqual(shapes(render(animation)), still, animation);
  const icon = readFileSync("public/icon.svg", "utf8").trim();
  assert.equal(logoSvg(), icon);
  const [iconViewport, ...iconShapes] = shapes(icon);
  assert.deepEqual(still.filter((shape) => !shape.startsWith("svg ")), iconShapes);
  assert.match(iconViewport, /viewBox="-170 0 2212 2212"/);
  assert.match(render("flow"), /<svg x="0" y="0" width="32" height="32" viewBox="-170 0 2212 2212">/);
  assert.doesNotMatch(render("flow"), /\b(?:fill-|stroke-)?opacity=/);
  assert.match(render("flow"), /viewBox="0 0 32 32"/);
});

test("the classes follow the prop; the mark stays hidden from screen readers and has no style attribute", () => {
  assert.match(render(), /<svg class="brand-mark" /);
  assert.match(render("flow"), /<svg class="brand-mark brand-mark-flow" /);
  assert.match(render("stack"), /<svg class="brand-mark brand-mark-stack" /);
  for (const animation of [undefined, "flow", "stack"] as const) {
    const svg = render(animation);
    assert.match(svg, /aria-hidden="true"/);
    assert.doesNotMatch(svg, /style=/);
    assert.match(svg, /class="brand-mark-ink brand-mark-mountain"/);
    assert.match(svg, /class="brand-mark-from"/);
    assert.match(svg, /class="brand-mark-to"/);
  }
});

test("the stylesheet holds the approved timings and leaves the still mark for reduced motion", () => {
  const css = readFileSync("app/brand-mark.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(css, /--brand-mark-dur: 1\.6s/);
  assert.match(css, /\.brand-mark-flow \.brand-mark-mountain \{\s*animation: brand-mark-flow var\(--brand-mark-dur\) ease-in-out infinite;/);
  assert.match(css, /@keyframes brand-mark-flow \{\s*0%,\s*100% \{\s*transform: translateY\(0\);\s*\}\s*35% \{\s*transform: translateY\(-7%\);/);
  assert.match(css, /\.brand-mark-stack \.brand-mark-mountain \{\s*animation: brand-mark-stack calc\(var\(--brand-mark-dur\) \* 1\.6\) ease-in-out infinite;/);
  assert.match(css, /@keyframes brand-mark-stack \{\s*0% \{\s*transform: translateY\(38%\);\s*\}\s*28%,\s*76% \{\s*transform: translateY\(0\);\s*\}\s*100% \{\s*transform: translateY\(38%\);/);
  assert.match(css, /:is\(\.brand-mark-flow, \.brand-mark-stack\) \.brand-mark-mountain \{\s*will-change: transform;/);
  assert.doesNotMatch(css, /\bopacity\s*:/);
  assert.match(css, /\[data-motion="reduced"\], \[data-motion="off"\]\) [^{]*\{\s*animation: none;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[^}]*\{\s*animation: none;/);
  // Loaded with every page.
  assert.match(readFileSync("app/layout.tsx", "utf8"), /import "\.\/brand-mark\.css";/);
});
