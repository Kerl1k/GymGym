import { YEAR_REVIEW_YEAR } from "./year-review-stats";

export const YEAR_REVIEW_PROMPT_KEY = `yearReview${YEAR_REVIEW_YEAR}PromptSeen`;
export const YEAR_REVIEW_STORIES_KEY = `yearReview${YEAR_REVIEW_YEAR}StoriesSeen`;

export function readLocalFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return true;
  }
}

export function writeLocalFlag(key: string) {
  try {
    localStorage.setItem(key, "1");
  } catch {
    // Private mode or blocked storage.
  }
}
