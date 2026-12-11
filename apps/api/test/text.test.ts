/** slugify: sin base de datos. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { slugify } from "../src/lib/text.ts";

test("slugify quita tildes y signos, y el + se vuelve plus", () => {
  assert.equal(slugify("Forro Silicona iPhone 13!"), "forro-silicona-iphone-13");
  assert.equal(slugify("Redmi Note 15 Pro+ 5G"), "redmi-note-15-pro-plus-5g");
  assert.notEqual(slugify("Redmi Note 15 Pro+ 5G"), slugify("Redmi Note 15 Pro 5G"));
  assert.equal(slugify("Cámara+"), "camara-plus");
});
