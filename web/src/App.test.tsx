import { renderToString } from "react-dom/server";
import { expect, test } from "vitest";
import { App } from "./App";

test("renders the AREA heading", () => {
  expect(renderToString(<App />)).toBe("<h1>AREA</h1>");
});
