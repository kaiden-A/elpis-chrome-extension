import { chromium } from "playwright";
import { extractPageContext } from "../lib/page-extract";

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`<!doctype html><html><head><title>Cell biology notes</title></head><body>
<nav>Navigation should disappear</nav>
<main><article><h1>Cell biology</h1><p>Mitochondria produce ATP. Ribosomes build proteins.</p>
<table><caption>Organelles</caption><tr><th>Name</th><th>Role</th></tr><tr><td>Mitochondria</td><td>ATP</td></tr><tr><td>Ribosome</td><td>Protein</td></tr></table>
<form><input value="secret" /><textarea>hidden</textarea><button>Buy</button></form></article></main>
<footer>Footer should disappear</footer></body></html>`);
  await page.evaluate(() => {
    const paragraph = document.querySelector("article p");
    const range = document.createRange();
    if (paragraph) range.selectNodeContents(paragraph);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    if (paragraph) selection?.addRange(range);
  });
  const result = await page.evaluate(extractPageContext, { includeTables: true });
  if (!result.text.includes("Mitochondria produce ATP")) throw new Error("article text missing");
  if (result.text.includes("Navigation")) throw new Error("nav leaked into text");
  if (result.text.includes("Buy")) throw new Error("button leaked into text");
  if (result.text.includes("secret")) throw new Error("input value leaked into text");
  if (result.tables.length !== 1) throw new Error("table not extracted");
  if (result.tables[0]?.rows.length !== 3) throw new Error("table rows missing");
  if (!result.selection.includes("Mitochondria")) throw new Error("selection missing");
  console.log("Page extraction OK:", {
    title: result.title,
    textChars: result.text.length,
    tables: result.tables.length,
    selectionChars: result.selection.length,
  });
  await browser.close();
}

void main();
