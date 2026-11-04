import { describe, expect, it } from "vitest";
import { baseOf, detectGroups, suggestForApplication, type DetectInput } from "@/lib/data/detect";

const p = (id: string, name: string, provider: string): DetectInput => ({ id, name, provider });

describe("baseOf", () => {
  it("drops generic words in any position", () => {
    expect(baseOf("recipe-app-db")).toBe("recipe");
    expect(baseOf("prod-recipe")).toBe("recipe");
    expect(baseOf("Recipe Web Staging")).toBe("recipe");
  });
  it("ignores case, separators and camelCase", () => {
    expect(baseOf("RecipeApp")).toBe("recipe");
    expect(baseOf("recipe_app")).toBe("recipe");
    expect(baseOf("recipe.app")).toBe("recipe");
  });
  it("keeps the meaningful words of a multi-word name", () => {
    expect(baseOf("camper-hub-api")).toBe("camper hub");
  });
  it("is empty when every word is generic", () => {
    expect(baseOf("api-prod")).toBe("");
  });
});

describe("detectGroups", () => {
  it("groups projects of different providers that share a base", () => {
    const groups = detectGroups([
      p("1", "recipe-app", "vercel"),
      p("2", "recipe-app-db", "supabase"),
      p("3", "recipe-prod", "neon"),
      p("4", "unrelated", "vercel"),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].key).toBe("recipe");
    expect(groups[0].suggestedName).toBe("Recipe");
    expect(groups[0].members.map((m) => m.id)).toEqual(["3", "2", "1"]); // by provider: neon, supabase, vercel
  });

  it("title-cases every word of the suggested name", () => {
    const [g] = detectGroups([p("1", "camper-hub", "vercel"), p("2", "camper-hub-db", "neon")]);
    expect(g.suggestedName).toBe("Camper Hub");
  });

  it("does not report a group from a single provider", () => {
    expect(detectGroups([p("1", "recipe", "vercel"), p("2", "recipe-web", "vercel")])).toEqual([]);
  });

  it("never groups a project whose base is empty", () => {
    expect(detectGroups([p("1", "api-prod", "vercel"), p("2", "db-dev", "neon")])).toEqual([]);
  });

  it("orders groups by size, then by key, and members by provider then name", () => {
    const groups = detectGroups([
      p("1", "zeta", "vercel"), p("2", "zeta", "neon"),
      p("3", "alpha", "vercel"), p("4", "alpha", "neon"), p("5", "alpha-db", "supabase"),
      p("6", "beta", "vercel"), p("7", "beta", "neon"),
    ]);
    expect(groups.map((g) => g.key)).toEqual(["alpha", "beta", "zeta"]);
    expect(groups[0].members.map((m) => m.provider)).toEqual(["neon", "supabase", "vercel"]);
  });

  it("returns nothing for no input", () => {
    expect(detectGroups([])).toEqual([]);
  });
});

describe("suggestForApplication", () => {
  const pool = [p("1", "recipe-app", "vercel"), p("2", "recipe-db", "neon"), p("3", "other", "vercel")];

  it("returns unassigned projects whose base equals the application's", () => {
    expect(suggestForApplication("Recipe app", pool).map((m) => m.id)).toEqual(["2", "1"]);
  });
  it("returns nothing when the application name normalizes to empty", () => {
    expect(suggestForApplication("Prod API", pool)).toEqual([]);
  });
  it("returns nothing when nothing matches", () => {
    expect(suggestForApplication("Camper", pool)).toEqual([]);
  });
});
