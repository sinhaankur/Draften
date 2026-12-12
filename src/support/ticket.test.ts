import { describe, it, expect } from "vitest";
import { ticketTitle, ticketBody, ticketUrl, collectDiagnostics, type Diagnostics } from "./ticket";

const diag: Diagnostics = {
  appVersion: "1.0.0", os: "macos", shell: "desktop",
  mode: "UI", board: "Onboarding", userAgent: "test-agent",
};

describe("support/ticket", () => {
  it("tags the title by kind", () => {
    expect(ticketTitle("feature", "add grid snapping")).toBe("[Feature] add grid snapping");
    expect(ticketTitle("bug", "undo breaks")).toBe("[Bug] undo breaks");
    expect(ticketTitle("problem", "cannot connect")).toBe("[Problem] cannot connect");
  });

  it("puts the description + a diagnostics block in the body", () => {
    const body = ticketBody("It crashes on export.", diag);
    expect(body).toContain("It crashes on export.");
    expect(body).toContain("<details><summary>Diagnostics</summary>");
    expect(body).toContain("Draften: 1.0.0");
    expect(body).toContain("macos / desktop");
    expect(body).toContain("Mode: UI");
    expect(body).toContain("Board: Onboarding");
  });

  it("falls back when no description is given", () => {
    expect(ticketBody("", diag)).toContain("_No description provided._");
  });

  it("builds a GitHub new-issue URL with title, body, and label", () => {
    const url = ticketUrl("bug", "undo breaks", "steps…", diag);
    expect(url).toContain("https://github.com/sinhaankur/Draften/issues/new?");
    const q = new URL(url).searchParams;
    expect(q.get("title")).toBe("[Bug] undo breaks");
    expect(q.get("labels")).toBe("bug");
    expect(q.get("body")).toContain("steps…");
  });

  it("maps kind → label", () => {
    expect(new URL(ticketUrl("feature", "x", "", diag)).searchParams.get("labels")).toBe("enhancement");
    expect(new URL(ticketUrl("problem", "x", "", diag)).searchParams.get("labels")).toBe("question");
  });

  it("collectDiagnostics fills sensible defaults", () => {
    const d = collectDiagnostics({ appVersion: "2.0.0" });
    expect(d.appVersion).toBe("2.0.0");
    expect(typeof d.os).toBe("string");
    expect(typeof d.userAgent).toBe("string");
  });
});
