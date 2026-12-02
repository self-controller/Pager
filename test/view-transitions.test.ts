import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// The rules of globals.css, "View transitions". A tab switch used to crossfade the root with an
// `animation` of its own on ::view-transition-old/new, which also replaced the browser's `plus-lighter`
// blend: everything the two tabs share flickered to 75 % halfway through. These hold the stylesheet
// and the code to what came out of that.

const root = join(__dirname, "..");
const css = readFileSync(join(root, "src/styles/globals.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** Every rule's selectors and declarations, those inside @media included (nested blocks are flattened). */
function rules(source: string): { selectors: string[]; decls: Map<string, string> }[] {
  const out: { selectors: string[]; decls: Map<string, string> }[] = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  for (const m of source.matchAll(re)) {
    const head = m[1]!.trim();
    if (head.startsWith("@") || /^(from|to|\d+%)/.test(head)) continue;
    const decls = new Map<string, string>();
    for (const d of m[2]!.split(";")) {
      const at = d.indexOf(":");
      if (at > 0) decls.set(d.slice(0, at).trim(), d.slice(at + 1).trim());
    }
    out.push({ selectors: head.split(",").map((s) => s.replace(/\s+/g, " ").trim()), decls });
  }
  return out;
}

const all = rules(css);
const isPicture = (s: string) => /::view-transition-(old|new)\(/.test(s);
/** A selector with its attribute values taken off: `[data-vt="push"]` is covered by `[data-vt]`. */
const general = (s: string) => s.replace(/\[([\w-]+)=[^\]]*\]/g, "[$1]");

describe("globals.css view transitions", () => {
  it("animates no old or new picture without saying how it blends", () => {
    const blended = new Set(all.filter((r) => r.decls.has("mix-blend-mode")).flatMap((r) => r.selectors.map(general)));
    const unblended = all
      .filter((r) => {
        const animation = r.decls.get("animation");
        return animation !== undefined && !/^none\b/.test(animation);
      })
      .flatMap((r) => r.selectors)
      .filter(isPicture)
      .filter((s) => !blended.has(general(s)));
    expect(unblended).toEqual([]);
  });

  it("cuts a transition nobody marked: the old picture isn't drawn and nothing animates", () => {
    const plain = (sel: string) => all.filter((r) => r.selectors.includes(sel));
    expect(plain("::view-transition-old(root)").some((r) => r.decls.get("display") === "none")).toBe(true);
    expect(plain("::view-transition-new(root)").some((r) => r.decls.get("animation") === "none")).toBe(true);
    expect(plain("::view-transition-group(root)").some((r) => r.decls.get("animation") === "none")).toBe(true);
  });

  it("animates a picture only under a mark (data-vt)", () => {
    const unmarked = all
      .filter((r) => {
        const animation = r.decls.get("animation");
        return animation !== undefined && !/^none\b/.test(animation);
      })
      .flatMap((r) => r.selectors)
      .filter((s) => /::view-transition/.test(s) && !s.includes("[data-vt"));
    expect(unmarked).toEqual([]);
  });
});

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe("navigations that ask for a view transition", () => {
  const files = sources(join(root, "src")).filter((f) => !f.endsWith("pageTransition.ts"));

  it("never come from the tabs: a tab switch is a cut", () => {
    for (const f of [
      "components/shell/SideNav.tsx",
      "components/shell/BottomTabBar.tsx",
      "components/shell/tabMemory.ts",
      "components/shell/useNativeTabs.ts",
    ]) {
      expect(readFileSync(join(root, "src", f), "utf8"), f).not.toMatch(/viewTransition\s*(:|=|\/\/|\n|\s+[a-z])/);
    }
  });

  it("are all marked as a push or a pop", () => {
    const unmarked = files.filter((f) => {
      const text = readFileSync(f, "utf8");
      return /\bviewTransition\b/.test(text) && !/\b(markTransition|pushLink)\b/.test(text);
    });
    expect(unmarked.map((f) => f.slice(root.length + 1))).toEqual([]);
  });
});
