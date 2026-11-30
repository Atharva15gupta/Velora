import { afterEach, describe, expect, it, vi } from "vitest";
import { crawlWebsitePages } from "../src/utils/resources/crawlPage";

const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

afterEach(() => fetchMock.mockReset());

const ok = (body: string) => ({ ok: true, status: 200, text: async () => body });
const fail = (status: number) => ({ ok: false, status, text: async () => "error page" });

describe("crawlWebsitePages", () => {
  it("normalizes paths, always includes the home page and skips failures", async () => {
    fetchMock.mockImplementation(async (url: string) => {
      const target = decodeURIComponent(url.replace("https://r.jina.ai/", ""));
      if (target.endsWith("/missing")) return fail(404);
      if (target.endsWith("/empty")) return ok("   ");
      return ok(`content of ${target}`);
    });

    const pages = await crawlWebsitePages("example.com/", [
      "docs",
      "/docs",
      "/missing",
      "/empty",
    ]);

    expect(pages).toEqual([
      { page: "/docs", content: "content of https://example.com/docs" },
      { page: "/", content: "content of https://example.com" },
    ]);
  });

  it("returns nothing when every page fails", async () => {
    fetchMock.mockRejectedValue(new Error("network down"));
    expect(await crawlWebsitePages("https://example.com")).toEqual([]);
  });
});
