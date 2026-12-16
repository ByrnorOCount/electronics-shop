import React, { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { productService } from "../../api";
import Spinner from "../../components/ui/Spinner";
import {
  getProductComparisonType,
  writeComparisonIds,
} from "./useProductComparison";

const formatLabel = (key) =>
  key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/^./, (character) => character.toUpperCase());

export default function ComparePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [incompatibleCount, setIncompatibleCount] = useState(0);

  const ids = useMemo(
    () =>
      (searchParams.get("ids") || "")
        .split(",")
        .map(Number)
        .filter((id) => Number.isInteger(id) && id > 0)
        .filter((id, index, allIds) => allIds.indexOf(id) === index)
        .slice(0, 4),
    [searchParams],
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all(
      ids.map((id) =>
        productService.getProductById(id).catch(() => null),
      ),
    ).then((loaded) => {
      if (!active) return;
      const validProducts = loaded.filter(Boolean);
      if (validProducts.length === 0) {
        setProducts([]);
        setIncompatibleCount(0);
        setLoading(false);
        return;
      }

      const firstCategoryId = validProducts[0].category_id;
      const firstComparisonType =
        getProductComparisonType(validProducts[0]);
      const compatibleProducts = validProducts.filter((product) =>
        firstComparisonType
          ? getProductComparisonType(product) === firstComparisonType
          : product.category_id === firstCategoryId,
      );
      setIncompatibleCount(validProducts.length - compatibleProducts.length);
      setProducts(compatibleProducts);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [ids.join(",")]);

  const specificationKeys = useMemo(() => {
    if (products.length < 2) return [];

    const firstSpecifications = products[0].specifications;
    if (
      !firstSpecifications ||
      typeof firstSpecifications !== "object" ||
      Array.isArray(firstSpecifications)
    ) {
      return [];
    }

    return Object.keys(firstSpecifications).filter(
      (key) =>
        key !== "comparisonType" &&
        products.every((product) => {
          const value = product.specifications?.[key];
          return value !== undefined && value !== null && value !== "";
        }),
    );
  }, [products]);

  const removeProduct = (id) => {
    const remaining = ids.filter((productId) => productId !== id);
    setProducts((current) =>
      current.filter((product) => product.id !== id),
    );
    writeComparisonIds(remaining);
    setSearchParams(remaining.length ? { ids: remaining.join(",") } : {});
  };

  const clearAll = () => {
    writeComparisonIds([]);
    setSearchParams({});
    setProducts([]);
  };

  if (loading) {
    return (
      <main className="flex min-h-[50vh] items-center justify-center">
        <Spinner size={10} />
      </main>
    );
  }

  if (products.length < 2) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-12 text-center">
        <h1 className="mb-3 text-3xl font-bold">Compare products</h1>
        <p className="mb-6 text-gray-600">
          {incompatibleCount > 0
            ? "The selected products belong to different categories. Select at least two products from the same category."
            : "Select at least two products to compare them side by side."}
        </p>
        <Link
          to="/products"
          className="rounded-md bg-indigo-600 px-5 py-3 font-semibold text-white"
        >
          Browse products
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Product comparison</h1>
          <p className="mt-1 text-gray-600">
            Compare up to 4 selected products side by side.
          </p>
        </div>
        <button
          type="button"
          onClick={clearAll}
          className="text-sm font-medium text-red-600"
        >
          Clear comparison
        </button>
      </div>

      {incompatibleCount > 0 && (
        <div
          role="status"
          className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          {incompatibleCount} unrelated product
          {incompatibleCount === 1 ? " was" : "s were"} excluded. Only products
          from the same category can be compared.
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border bg-white shadow-sm">
        <table className="w-full min-w-[800px] table-fixed">
          <thead>
            <tr>
              <th className="w-40 border-b bg-gray-50 p-4 text-left text-sm text-gray-600">
                Product
              </th>
              {products.map((product) => (
                <th key={product.id} className="border-b border-l p-4 align-top">
                  <button
                    type="button"
                    onClick={() => removeProduct(product.id)}
                    className="mb-2 block text-xs font-medium text-red-600"
                  >
                    Remove
                  </button>
                  <Link
                    to={`/products/${product.id}`}
                    className="block hover:text-indigo-700"
                  >
                    <img
                      src={product.image_url}
                      alt={product.name}
                      className="mx-auto mb-3 h-36 w-full rounded object-cover"
                    />
                    <span className="text-base font-bold">{product.name}</span>
                  </Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[
              ["Price", (product) => `$${Number(product.price).toFixed(2)}`],
              ["Category", (product) => product.category_name || "Uncategorized"],
              ["Stock", (product) =>
                Number(product.stock) > 0
                  ? `${product.stock} available`
                  : "Out of stock"],
            ].map(([label, getValue]) => (
              <tr key={label}>
                <th className="border-t bg-gray-50 p-4 text-left text-sm text-gray-700">
                  {label}
                </th>
                {products.map((product) => (
                  <td key={product.id} className="border-l border-t p-4 text-sm">
                    {getValue(product)}
                  </td>
                ))}
              </tr>
            ))}
            {specificationKeys.map((key) => (
              <tr key={key}>
                <th className="border-t bg-gray-50 p-4 text-left text-sm text-gray-700">
                  {formatLabel(key)}
                </th>
                {products.map((product) => (
                  <td key={product.id} className="border-l border-t p-4 text-sm">
                    {product.specifications?.[key] ?? "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
