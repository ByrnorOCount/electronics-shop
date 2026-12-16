import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useApi } from "../../hooks/useApi";
import ProductCard from "./components/ProductCard";
import ProductFilter from "./components/ProductFilter";
import Pagination from "../../components/ui/Pagination";
import { productService } from "../../api";
import { useDebounce } from "../../hooks/useDebounce";
import Spinner from "../../components/ui/Spinner";
import ComparisonTray from "./components/ComparisonTray";
import {
  getProductComparisonType,
  useProductComparison,
} from "./useProductComparison";
import toast from "react-hot-toast";
import {
  readProductListPreferences,
  writeProductListPreferences,
} from "./productListPreferences";

const ProductsPage = () => {
  const {
    comparisonIds,
    comparisonCategoryId,
    comparisonType,
    toggleComparison,
    clearComparison,
  } = useProductComparison();
  const {
    data: productData,
    isLoading,
    isError,
    request: fetchProducts,
  } = useApi(productService.getProducts);
  const { data: categories, request: fetchCategories } = useApi(
    productService.getProductCategories,
  );
  const { data: subcategories, request: fetchSubcategories } = useApi(
    productService.getProductSubcategories,
  );

  const [searchParams, setSearchParams] = useSearchParams();
  const rememberedPreferences = useMemo(
    readProductListPreferences,
    [],
  );
  const [pageSize, setPageSize] = useState(() => {
    const urlSize = Number(searchParams.get("limit"));
    if ([12, 24, 48].includes(urlSize)) return urlSize;
    return rememberedPreferences.limit;
  });
  // Local state for the search input to allow for debouncing
  const [searchTerm, setSearchTerm] = useState(
    searchParams.has("search")
      ? searchParams.get("search") || ""
      : rememberedPreferences.search,
  );

  // Derive filters and page from URL search params
  const { filters, currentPage } = useMemo(() => {
    const page = parseInt(searchParams.get("page") || "1", 10);
    const hideOutOfStockParam = searchParams.get("hide_out_of_stock");

    const currentFilters = {
      search: searchParams.has("search")
        ? searchParams.get("search") || ""
        : rememberedPreferences.search,
      category: searchParams.has("category")
        ? searchParams.get("category") || ""
        : rememberedPreferences.category,
      subcategory: searchParams.has("subcategory")
        ? searchParams.get("subcategory") || ""
        : searchParams.has("category")
          ? ""
          : rememberedPreferences.subcategory,
      sortBy: searchParams.get("sortBy") || rememberedPreferences.sortBy,
      sortOrder:
        searchParams.get("sortOrder") || rememberedPreferences.sortOrder,
      // Default to true if the param is not present
      hide_out_of_stock:
        hideOutOfStockParam === null
          ? rememberedPreferences.hide_out_of_stock
          : hideOutOfStockParam === "true",
    };
    return { filters: currentFilters, currentPage: page };
  }, [searchParams]);

  // Debounce the search term from the local state
  const debouncedSearchTerm = useDebounce(searchTerm, 500);

  // Effect to update the URL when the debounced search term changes
  useEffect(() => {
    const params = new URLSearchParams(searchParams);
    if (debouncedSearchTerm) {
      params.set("search", debouncedSearchTerm);
    } else {
      params.delete("search");
    }
    // Reset to page 1 on search by removing the page param (page 1 is default)
    params.delete("page");
    setSearchParams(params, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearchTerm]);

  const defaultFilters = {
    category: "",
    subcategory: "",
    sortBy: "created_at",
    sortOrder: "desc",
    hide_out_of_stock: true,
  };

  const handleFilterChange = (newFilters) => {
    // Update local search term immediately for a responsive input field
    setSearchTerm(newFilters.search);

    if (newFilters.category !== filters.category && newFilters.subcategory) {
      newFilters = { ...newFilters, subcategory: "" };
    }

    const params = new URLSearchParams(searchParams);
    // Reset to page 1 when filters change by removing the page param
    params.delete("page");
    Object.entries(newFilters).forEach(([key, value]) => {
      // The search term is handled by its own debounced effect
      if (key !== "search") {
        // If the value is the same as the default, remove it from the URL.
        // Otherwise, set it.
        const isDefault =
          defaultFilters.hasOwnProperty(key) && value === defaultFilters[key];
        if (isDefault || value === "" || value === null) {
          params.delete(key);
        } else {
          params.set(key, String(value));
        }
      }
    });
    setSearchParams(params, { replace: true });
  };

  const handlePageChange = (newPage) => {
    const params = new URLSearchParams(searchParams);
    if (newPage === 1) {
      params.delete("page"); // Page 1 is the default, so remove the param
    } else {
      params.set("page", String(newPage));
    }
    setSearchParams(params, { replace: true });
  };

  const handlePageSizeChange = (newPageSize) => {
    setPageSize(newPageSize);
    const params = new URLSearchParams(searchParams);
    params.delete("page");
    if (newPageSize === 12) {
      params.delete("limit");
    } else {
      params.set("limit", String(newPageSize));
    }
    setSearchParams(params, { replace: true });
  };

  useEffect(() => {
    // Fetch categories once on component mount
    fetchCategories();
    fetchSubcategories();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // Fetch products whenever filters or page changes
    fetchProducts({ ...filters, page: currentPage, limit: pageSize });
  }, [filters, currentPage, pageSize, fetchProducts]);

  useEffect(() => {
    writeProductListPreferences({
      ...filters,
      limit: pageSize,
    });
  }, [filters, pageSize]);

  const products = productData?.products;
  const totalPages = productData?.totalPages;

  if (isError)
    return (
      <div className="text-center p-8 text-red-500">
        Failed to fetch products. Please try again later.
      </div>
    );

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold mb-6">Our Products</h1>
      <ProductFilter
        filters={filters}
        onFilterChange={handleFilterChange}
        searchTerm={searchTerm}
        isSearching={isLoading}
        categories={categories || []}
        subcategories={subcategories || []}
        pageSize={pageSize}
        onPageSizeChange={handlePageSizeChange}
      />
      {isLoading && (!products || products.length === 0) ? (
        <div className="flex justify-center py-12">
          <Spinner size={10} />
        </div>
      ) : products && products.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {products.map((product) =>
            (() => {
              const productComparisonType = getProductComparisonType(product);
              const matchingSubcategory = (subcategories || []).find(
                (subcategory) =>
                  subcategory.category_id === product.category_id &&
                  subcategory.value?.endsWith(`:${productComparisonType}`),
              );
              const isUniqueSubcategory =
                matchingSubcategory &&
                Number(matchingSubcategory.product_count) === 1;

              return (
                <ProductCard
                  key={product.id}
                  product={product}
                  isComparisonSelected={comparisonIds.includes(product.id)}
                  onComparisonToggle={(selectedProduct) => {
                    const result = toggleComparison(selectedProduct);
                    if (result.reason === "category") {
                      toast.error(
                        "Choose products from the same subcategory to compare.",
                        { id: "comparison-category" },
                      );
                    }
                  }}
                  comparisonLimitReached={
                    isUniqueSubcategory ||
                    comparisonIds.length >= 4 ||
                    (!comparisonIds.includes(product.id) &&
                      ((comparisonCategoryId &&
                        comparisonCategoryId !== product.category_id) ||
                        (comparisonType &&
                          productComparisonType &&
                          comparisonType !== productComparisonType)))
                  }
                  comparisonUnavailableReason={
                    isUniqueSubcategory ? "No equivalent to compare" : null
                  }
                />
              );
            })(),
          )}
        </div>
      ) : (
        <p className="text-center text-gray-500 mt-8">
          No products found matching your criteria.
        </p>
      )}
      <ComparisonTray
        comparisonIds={comparisonIds}
        clearComparison={clearComparison}
      />
      <Pagination
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={handlePageChange}
      />
    </div>
  );
};

export default ProductsPage;
