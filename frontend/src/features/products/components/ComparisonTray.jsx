import React from "react";
import { useNavigate } from "react-router-dom";
import { COMPARISON_LIMIT } from "../useProductComparison";

export default function ComparisonTray({
  comparisonIds,
  clearComparison,
}) {
  const navigate = useNavigate();

  if (comparisonIds.length === 0) return null;

  return (
    <aside
      aria-label="Product comparison"
      className="fixed bottom-4 left-1/2 z-40 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 rounded-2xl border border-gray-700 bg-gray-900 px-4 py-3 text-white shadow-2xl"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium" aria-live="polite">
          <span className="font-bold">{comparisonIds.length}</span>
          /{COMPARISON_LIMIT} products selected
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={clearComparison}
            className="rounded-lg px-3 py-2 text-sm text-gray-300 hover:bg-gray-800 hover:text-white"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={() =>
              navigate(`/compare?ids=${comparisonIds.join(",")}`)
            }
            disabled={comparisonIds.length < 2}
            className="rounded-lg bg-indigo-500 px-4 py-2 text-sm font-semibold hover:bg-indigo-400 disabled:cursor-not-allowed disabled:bg-gray-600"
          >
            Compare
          </button>
        </div>
      </div>
    </aside>
  );
}
