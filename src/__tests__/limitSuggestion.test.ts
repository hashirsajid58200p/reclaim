import { suggestDailyLimit } from "../utils/limitSuggestion";

describe("Limit Suggestion Utility", () => {
  describe("suggestDailyLimit", () => {
    it("returns 30 minutes default when usage is 0 and no history", () => {
      const suggestion = suggestDailyLimit(0, undefined);
      expect(suggestion.hours).toBe(0);
      expect(suggestion.minutes).toBe(30);
      expect(suggestion.limitMs).toBe(30 * 60 * 1000);
      expect(suggestion.reason).toBe("default");
    });

    it("suggests 25% reduction based on today usage rounded to 15m step", () => {
      // 60 minutes today -> 25% reduction is 45 minutes
      const suggestion = suggestDailyLimit(60 * 60 * 1000);
      expect(suggestion.hours).toBe(0);
      expect(suggestion.minutes).toBe(45);
      expect(suggestion.limitMs).toBe(45 * 60 * 1000);
      expect(suggestion.reason).toBe("today_baseline");
    });

    it("prioritizes historical average over today baseline if available", () => {
      // 120 minutes historical average -> 25% reduction is 90 minutes (1h 30m)
      const suggestion = suggestDailyLimit(10 * 60 * 1000, 120 * 60 * 1000);
      expect(suggestion.hours).toBe(1);
      expect(suggestion.minutes).toBe(30);
      expect(suggestion.limitMs).toBe(90 * 60 * 1000);
      expect(suggestion.reason).toBe("historical_reduction");
    });

    it("enforces minimum floor of 15 minutes", () => {
      // 5 minutes today -> target 3.75m -> clamped to minimum 15m
      const suggestion = suggestDailyLimit(5 * 60 * 1000);
      expect(suggestion.limitMs).toBe(15 * 60 * 1000);
      expect(suggestion.minutes).toBe(15);
    });
  });
});
