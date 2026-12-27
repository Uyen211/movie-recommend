import { describe, expect, it } from "vitest";
import { isSafeHttpUrl, normalizeViSearch } from "./viText";

describe("Vietnamese search & URL safety", () => {
  it("normalizes Vietnamese diacritics and đ stroke accurately", () => {
    expect(normalizeViSearch("Những thước phim khiến tôi day dứt — Nguyễn, Ỹ, Ễ, Ặ")).toBe(
      "nhung thuoc phim khien toi day dut — nguyen, y, e, a"
    );
    expect(normalizeViSearch("Đất Rừng Phương Nam")).toBe("dat rung phuong nam");
  });

  it("blocks dangerous URL schemes and accepts http/https", () => {
    expect(isSafeHttpUrl("https://letterboxd.com/film/past-lives/")).toBe(true);
    expect(isSafeHttpUrl("http://localhost:3001")).toBe(true);
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("data:text/html,<h1>hi</h1>")).toBe(false);
    expect(isSafeHttpUrl("")).toBe(false);
  });
});
