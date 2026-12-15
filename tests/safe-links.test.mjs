import test from "node:test";
import assert from "node:assert/strict";
import { safeFbclmLink } from "../lib/safe-links.ts";

test("only HTTPS match and legacy search links from trusted providers are opened", () => {
  assert.equal(safeFbclmLink("https://fbclm.net/pagina-de-partido/?id=32118"), "https://fbclm.net/pagina-de-partido/?id=32118");
  assert.equal(safeFbclmLink("https://www.google.com/search?q=fbclm"), "https://www.google.com/search?q=fbclm");
  for (const unsafe of ["javascript:alert(1)", "data:text/html,hi", "//fbclm.net/", "http://fbclm.net/", "https://fbclm.net.evil.example/", "https://user@fbclm.net/", "https://fbclm.net:444/", "https://google.com/redirect?q=bad"]) {
    assert.equal(safeFbclmLink(unsafe), undefined, unsafe);
  }
});
