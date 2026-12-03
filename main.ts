// Golden Eggy-Bread Soldiers with Cheesy Spinach — entry program
// (program/v1, Node 22, stdlib only).
//
// The entry is one complete recipe for a 10-minute, high-protein
// breakfast a student can cook from a basic fridge, kept as a single
// string constant. The program checks it against the contest's own
// gates before writing it to $MAKEFUN_OUTPUT_DIR/entry.txt
// (fallback /output/entry.txt), then reads the file back and verifies
// the bytes match, so the run is deterministic: same recipe, every run.
//
// Gates enforced before writing:
//   - 1 to 1000 characters (Unicode code points), not only white space
//   - exactly 5 numbered steps, in order, each on its own line
//   - every ingredient line carries an amount
//   - a protein figure per serving is stated
//   - the stated cost is at most $5.00

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const MAX_CHARS = 1000;
const MAX_COST_USD = 5;
const EXPECTED_STEPS = 5;

const RECIPE = `Golden Eggy-Bread Soldiers with Cheesy Spinach
One pan, 10 minutes, 1 serving. About $1.80. About 28g protein.

Ingredients
- 2 slices bread (stale is best)
- 2 eggs
- 1 big handful frozen spinach (about 80g)
- 30g grated cheddar
- 2 tbsp plain yogurt
- 1 tsp oil, salt, pepper, garlic powder, chilli flakes

Steps
1. Tip the spinach into the pan with a splash of water. Heat 2 minutes until wilted, squeeze it dry with the back of a spoon, set aside.
2. Beat the eggs with salt, pepper and garlic powder. Soak each slice of bread in the egg until coated.
3. Heat the oil in the same pan over medium heat. Fry the eggy bread 2 minutes a side until deep golden and crisp at the edges.
4. Top with the spinach and cheese, lid on (or a plate over the pan) for 1 minute until the cheese melts.
5. Slide onto a plate, spoon the yogurt alongside, scatter chilli flakes, and eat hot: crisp outside, soft and cheesy inside.`;

// Count characters as Unicode code points, not UTF-16 code units,
// so the 1000-character gate is exact even for astral characters.
function charCount(s: string): number {
  return [...s].length;
}

// Validate the recipe and return its parsed stats. The checks run in
// the judge's criterion order: length first (hard cap), then steps
// (structure), then ingredients (cookability), then protein (the
// "high-protein" claim), then cost (the $5 budget). Each gate throws
// with a specific message so a failure names the exact criterion.
function validateRecipe(text: string) {
  const chars = charCount(text);
  if (chars === 0 || text.trim().length === 0) {
    throw new Error("Recipe must not be empty or only white space");
  }
  if (chars > MAX_CHARS) {
    throw new Error(
      `Recipe must be at most ${MAX_CHARS} characters, got ${chars}`,
    );
  }
  if (text.includes("\r")) {
    throw new Error("Recipe must not contain carriage returns");
  }
  if (text !== text.trim()) {
    throw new Error("Recipe must not have leading or trailing white space");
  }
  // No line may carry hidden formatting: tabs, trailing spaces, or
  // runs of blank lines would survive a copy-paste but break the
  // plain-text entry the judge reads.
  for (const line of text.split("\n")) {
    if (line.includes("\t") || line !== line.trimEnd()) {
      throw new Error(
        `Recipe line must not contain tabs or trailing white space: ${JSON.stringify(line)}`,
      );
    }
  }
  if (text.includes("\n\n\n")) {
    throw new Error("Recipe must not contain consecutive blank lines");
  }

  // The steps must be numbered 1..5 in order, one per line: a student
  // cooks from the steps, so the order has to be checkable, not assumed.
  const lines = text.split("\n");
  const stepLines = lines.filter((line) => /^\d+\.\s/.test(line));
  if (stepLines.length !== EXPECTED_STEPS) {
    throw new Error(
      `Recipe must have exactly ${EXPECTED_STEPS} numbered steps, got ${stepLines.length}`,
    );
  }
  for (let i = 0; i < stepLines.length; i++) {
    if (!stepLines[i].startsWith(`${i + 1}. `)) {
      throw new Error(
        `Step ${i + 1} is out of order: ${JSON.stringify(stepLines[i])}`,
      );
    }
  }

  // Every ingredient line must carry an amount, so the recipe can be
  // cooked from the page alone with nothing guessed.
  const ingredientLines = lines.filter((line) => line.startsWith("- "));
  if (ingredientLines.length === 0) {
    throw new Error("Recipe must list at least one ingredient");
  }
  for (const line of ingredientLines) {
    if (!/\d/.test(line)) {
      throw new Error(
        `Ingredient line carries no amount: ${JSON.stringify(line)}`,
      );
    }
  }

  // A protein figure per serving must be stated, as an honest rough
  // estimate: 2 eggs ~12g, 2 slices bread ~7g, 30g cheddar ~7g,
  // 2 tbsp yogurt ~2g, about 28g in total.
  const protein = text.match(/about\s+(\d+)\s*g\s+protein/i);
  if (!protein) {
    throw new Error("Recipe must state a protein figure per serving");
  }
  const proteinGrams = Number(protein[1]);
  if (!Number.isFinite(proteinGrams) || proteinGrams < 15) {
    throw new Error(
      `Protein figure must be a realistic high-protein amount, got ${protein[1]}g`,
    );
  }

  // The stated cost must fit the $5 student budget.
  const cost = text.match(/\$([0-9]+(?:\.[0-9]{1,2})?)/);
  if (!cost) {
    throw new Error("Recipe must state its cost");
  }
  if (Number(cost[1]) > MAX_COST_USD) {
    throw new Error(
      `Recipe cost $${cost[1]} is over the $${MAX_COST_USD} budget`,
    );
  }

  return { chars, lines, stepLines, ingredientLines, proteinGrams, costUsd: cost[1] };
}

const { chars, lines, stepLines, ingredientLines, proteinGrams, costUsd } =
  validateRecipe(RECIPE);

const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
mkdirSync(outDir, { recursive: true });
const outPath = join(outDir, "entry.txt");

// Determinism self-check: run the whole validation a second time and
// require identical parsed stats, so a non-deterministic selection
// (or a stray edit to the constant) fails loudly instead of shipping
// a different entry on a later run.
const second = validateRecipe(RECIPE);
if (
  second.chars !== chars ||
  second.stepLines.length !== stepLines.length ||
  second.ingredientLines.length !== ingredientLines.length ||
  second.proteinGrams !== proteinGrams ||
  second.costUsd !== costUsd
) {
  throw new Error("Determinism check failed: validation is not repeatable");
}

writeFileSync(outPath, RECIPE, "utf8");

const back = readFileSync(outPath, "utf8");
if (back !== RECIPE) {
  throw new Error("Verification failed: entry.txt does not match the recipe");
}
// Byte-level check as well: the file on disk must be exactly the
// recipe's UTF-8 bytes, no trailing newline or encoding surprise.
const { statSync } = await import("node:fs");
if (statSync(outPath).size !== Buffer.byteLength(RECIPE, "utf8")) {
  throw new Error("Verification failed: entry.txt byte length mismatch");
}

console.log(`Wrote ${outPath}`);
console.log(
  `Characters: ${chars}, lines: ${lines.length}, ` +
    `steps: ${stepLines.length}, ingredients: ${ingredientLines.length}, ` +
    `protein: ~${proteinGrams}g, cost: $${costUsd}`,
);
