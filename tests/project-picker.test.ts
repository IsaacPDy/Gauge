import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProjectPicker } from "@/app/(app)/applications/[id]/project-picker";

describe("project picker", () => {
  it("shows a tab per provider and keeps every provider's projects in the form", () => {
    const html = renderToStaticMarkup(createElement(ProjectPicker, { providers: [
      { id: "vercel", name: "Vercel", projects: [{ id: "p1", name: "camper-hub", account: "isaacpauldy", otherApp: null }] },
      { id: "neon", name: "Neon", projects: [{ id: "p2", name: "GCF Inventory", account: "Isaac Paul", otherApp: "Church" }] },
    ] }));
    expect(html).toMatch(/role="tab"[^>]*aria-selected="true"[^>]*>Vercel/);
    expect(html).toMatch(/role="tab"[^>]*aria-selected="false"[^>]*>Neon/);
    expect(html).toContain('value="p1"');
    expect(html).toContain('value="p2"');
    expect(html).toMatch(/id="panel-neon"[^>]*hidden/);
    expect(html).toContain("currently in Church");
    expect(html).not.toContain("· Vercel");
  });
});
