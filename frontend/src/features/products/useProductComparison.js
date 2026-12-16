import { useCallback, useEffect, useState } from "react";

export const COMPARISON_STORAGE_KEY = "electronics-shop:comparison";
export const COMPARISON_CHANGE_EVENT = "electronics-shop:comparison-change";
export const COMPARISON_LIMIT = 4;
export const COMPARISON_CATEGORY_KEY = "electronics-shop:comparison-category";
export const COMPARISON_TYPE_KEY = "electronics-shop:comparison-type";

export function getProductComparisonType(product) {
  return (
    product?.comparisonType ||
    product?.specifications?.comparisonType ||
    null
  );
}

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
  if (normalized.length === 0) {
    window.localStorage.removeItem(COMPARISON_CATEGORY_KEY);
  }
  window.dispatchEvent(
    new CustomEvent(COMPARISON_CHANGE_EVENT, { detail: normalized }),
  );
  return normalized;
}

export function readComparisonCategoryId() {
  const categoryId = Number(
    window.localStorage.getItem(COMPARISON_CATEGORY_KEY),
  );
  return Number.isInteger(categoryId) && categoryId > 0 ? categoryId : null;
}

export function readComparisonType() {
  return window.localStorage.getItem(COMPARISON_TYPE_KEY) || null;
}

export function writeComparisonType(comparisonType) {
  if (comparisonType) {
    window.localStorage.setItem(COMPARISON_TYPE_KEY, comparisonType);
  } else {
    window.localStorage.removeItem(COMPARISON_TYPE_KEY);
  }
}

export function writeComparisonCategoryId(categoryId) {
  if (categoryId) {
    window.localStorage.setItem(
      COMPARISON_CATEGORY_KEY,
      String(categoryId),
    );
  } else {
    window.localStorage.removeItem(COMPARISON_CATEGORY_KEY);
    window.localStorage.removeItem(COMPARISON_TYPE_KEY);
  }
}

export function useProductComparison() {
  const [comparisonIds, setComparisonIds] = useState(readComparisonIds);
  const [comparisonCategoryId, setComparisonCategoryId] = useState(
    readComparisonCategoryId,
  );
  const [comparisonType, setComparisonType] = useState(
    readComparisonType,
  );

  useEffect(() => {
    const syncIds = (event) => {
      if (event?.detail && Array.isArray(event.detail)) {
        setComparisonIds(event.detail);
        setComparisonCategoryId(readComparisonCategoryId());
        setComparisonType(readComparisonType());
        return;
      }
      setComparisonIds(readComparisonIds());
      setComparisonCategoryId(readComparisonCategoryId());
      setComparisonType(readComparisonType());
    };

    window.addEventListener(COMPARISON_CHANGE_EVENT, syncIds);
    window.addEventListener("storage", syncIds);
    return () => {
      window.removeEventListener(COMPARISON_CHANGE_EVENT, syncIds);
      window.removeEventListener("storage", syncIds);
    };
  }, []);

  const toggleComparison = useCallback((product) => {
    const id = Number(product?.id);
    const normalizedCategoryId = Number(product?.category_id);
    const normalizedComparisonType = getProductComparisonType(product);
    const current = readComparisonIds();
    const isSelected = current.includes(id);
    const selectedCategoryId = readComparisonCategoryId();
    const selectedComparisonType = readComparisonType();

    if (!isSelected && current.length >= COMPARISON_LIMIT) {
      return { changed: false, reason: "limit", ids: current };
    }

    if (
      !isSelected &&
      selectedCategoryId &&
      normalizedCategoryId &&
      selectedCategoryId !== normalizedCategoryId
    ) {
      return {
        changed: false,
        reason: "category",
        ids: current,
        categoryId: selectedCategoryId,
      };
    }

    if (
      !isSelected &&
      selectedComparisonType &&
      normalizedComparisonType &&
      selectedComparisonType !== normalizedComparisonType
    ) {
      return {
        changed: false,
        reason: "category",
        ids: current,
        categoryId: selectedCategoryId,
        comparisonType: selectedComparisonType,
      };
    }

    const next = isSelected
      ? current.filter((comparisonId) => comparisonId !== id)
      : [...current, id];

    const nextCategoryId =
      next.length === 0
        ? null
        : (selectedCategoryId || normalizedCategoryId || null);
    const nextComparisonType =
      next.length === 0
        ? null
        : (selectedComparisonType || normalizedComparisonType || null);

    setComparisonIds(writeComparisonIds(next));
    setComparisonCategoryId(nextCategoryId);
    setComparisonType(nextComparisonType);
    writeComparisonCategoryId(nextCategoryId);
    writeComparisonType(nextComparisonType);
    return {
      changed: true,
      reason: isSelected ? "removed" : "added",
      ids: next,
      categoryId: nextCategoryId,
      comparisonType: nextComparisonType,
    };
  }, []);

  const clearComparison = useCallback(() => {
    setComparisonIds(writeComparisonIds([]));
    setComparisonCategoryId(null);
    setComparisonType(null);
    writeComparisonCategoryId(null);
    writeComparisonType(null);
  }, []);

  return {
    comparisonIds,
    comparisonCategoryId,
    comparisonType,
    toggleComparison,
    clearComparison,
  };
}
