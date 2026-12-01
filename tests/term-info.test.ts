import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CardHeader, Label, StatCard, Th } from "@/components/ui";

describe("plain-language term help", () => {
  it("gives billing-cycle help its own button and leaves ordinary headings alone", () => {
    const html = renderToStaticMarkup(createElement(CardHeader, { title: "Billing cycle" }));
    const target = html.match(/popovertarget="([^"]+)"/i)?.[1];
    expect(html).toContain('aria-label="What does Billing cycle mean?"');
    expect(target).toBeTruthy();
    expect(html).toContain(`id="${target}" popover="auto"`);
    expect(html).toContain("when your provider counts usage for a bill");
    expect(renderToStaticMarkup(createElement(CardHeader, { title: "Overview" }))).not.toMatch(/popovertarget/i);
  });

  it("keeps info buttons out of form labels and dashboard links", () => {
    const field = renderToStaticMarkup(createElement(Label, { htmlFor: "quota", children: "Alert thresholds" }));
    expect(field).toMatch(/<label for="quota"[^>]*>Alert thresholds<\/label>\s*<button type="button"/);

    const stat = renderToStaticMarkup(createElement(StatCard, { label: "Monitored resources", value: 3, href: "/providers/resources" }));
    expect(stat).toContain('href="/providers/resources"');
    expect(stat).toContain('aria-label="What does Monitored resources mean?"');
    expect(stat.match(/<a\b[^>]*>[\s\S]*?<\/a>/)?.[0]).not.toContain("<button");
  });

  it("uses a distinct popover target for each occurrence", () => {
    const html = renderToStaticMarkup(createElement("table", null, createElement("thead", null,
      createElement("tr", null, createElement(Th, null, "Scope"), createElement(Th, null, "Scope")),
    )));
    const targets = Array.from(html.matchAll(/popovertarget="([^"]+)"/gi), ([, id]) => id);
    expect(targets).toHaveLength(2);
    expect(new Set(targets).size).toBe(2);
  });
});
