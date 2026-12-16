import { useCallback, useEffect, useState } from "react";

export const COMPARISON_STORAGE_KEY = "electronics-shop:comparison";
export const COMPARISON_CHANGE_EVENT = "electronics-shop:comparison-change";
export const COMPARISON_LIMIT = 4;

export function readComparisonIds() {
  try {
    const stored = JSON.parse(
      window.localStorage.getItem(COMPARISON_STORAGE_KEY) || "[]",
    );
    if (!Array.isArray(stored)) return [];

    return [...new Set(
      stored
        .map(Number)
        .filter((id) => Number.isInteger(id) && id > 0),
    )].slice(0, COMPARISON_LIMIT);
  } catch {
    return [];
  }
}

export function writeComparisonIds(ids) {
  const normalized = [...new Set(ids)]
    .map(Number)
    .filter((id) => Number.isInteger(id) && id > 0)
    .slice(0, COMPARISON_LIMIT);

  window.localStorage.setItem(
    COMPARISON_STORAGE_KEY,
    JSON.stringify(normalized),
  );
  window.dispatchEvent(
    new CustomEvent(COMPARISON_CHANGE_EVENT, { detail: normalized }),
  );
  return normalized;
}

export function useProductComparison() {
  const [comparisonIds, setComparisonIds] = useState(readComparisonIds);

  useEffect(() => {
    const syncIds = (event) => {
      if (event?.detail && Array.isArray(event.detail)) {
        setComparisonIds(event.detail);
        return;
      }
      setComparisonIds(readComparisonIds());
    };

    window.addEventListener(COMPARISON_CHANGE_EVENT, syncIds);
    window.addEventListener("storage", syncIds);
    return () => {
      window.removeEventListener(COMPARISON_CHANGE_EVENT, syncIds);
      window.removeEventListener("storage", syncIds);
    };
  }, []);

  const toggleComparison = useCallback((productId) => {
    const id = Number(productId);
    const current = readComparisonIds();
    const isSelected = current.includes(id);

    if (!isSelected && current.length >= COMPARISON_LIMIT) {
      return { changed: false, reason: "limit", ids: current };
    }

    const next = isSelected
      ? current.filter((comparisonId) => comparisonId !== id)
      : [...current, id];
    setComparisonIds(writeComparisonIds(next));
    return {
      changed: true,
      reason: isSelected ? "removed" : "added",
      ids: next,
    };
  }, []);

  const clearComparison = useCallback(() => {
    setComparisonIds(writeComparisonIds([]));
  }, []);

  return { comparisonIds, toggleComparison, clearComparison };
}
