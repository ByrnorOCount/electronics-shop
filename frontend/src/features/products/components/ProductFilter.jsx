import React from "react";
import Select from "../../../components/ui/Select";
import Spinner from "../../../components/ui/Spinner";

const ProductFilter = ({
  filters,
  onFilterChange,
  categories = [],
  subcategories = [],
  searchTerm,
  isSearching,
  pageSize,
  onPageSizeChange,
}) => {
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    onFilterChange({ ...filters, [name]: value });
  };

  const handleCheckboxChange = (e) => {
    const { name, checked } = e.target;
    onFilterChange({ ...filters, [name]: checked });
  };

  const handleReset = () => {
    // Pass a minimal object. The parent component knows the defaults.
    onFilterChange({
      search: "",
      ...Object.fromEntries(
        Object.keys(filters).map((key) => [key, undefined])
      ),
    });
  };

  return (
    <div className="mb-6 rounded-lg bg-white p-3 shadow-sm">
      <div className="flex flex-wrap items-end gap-3 xl:flex-nowrap">
        {/* Search Input */}
        <div className="relative min-w-[180px] flex-[2_1_200px] xl:flex-[1_1_200px]">
          <input
            type="text"
            name="search"
            value={searchTerm}
            onChange={handleInputChange}
            placeholder="Search by name..."
            className="w-full px-3 py-2 pr-10 border border-gray-300 rounded-md focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
          />
          {isSearching && (
            <div className="absolute top-1/2 right-3 -translate-y-1/2">
              <Spinner size={5} />
            </div>
          )}
        </div>

        {/* Category Select */}
        <div className="min-w-[160px] flex-[1_1_160px]">
          <Select
            name="category"
            value={filters.category}
            onChange={handleInputChange}
            options={[
              { value: "", label: "All Categories" },
              ...categories.map((cat) => ({
                value: cat.name,
                label: cat.name,
              })),
            ]}
            placeholder="Filter by Category"
          />
        </div>

        <div className="min-w-[240px] flex-[1_1_240px]">
          <Select
            name="subcategory"
            value={filters.subcategory}
            onChange={handleInputChange}
            options={[
              { value: "", label: "All Subcategories" },
              ...subcategories
                .filter(
                  (subcategory) =>
                    !filters.category ||
                    subcategory.category_name === filters.category,
                )
                .map((subcategory) => ({
                  value: subcategory.value,
                  label: subcategory.label || subcategory.value,
                })),
            ]}
            placeholder="Filter by Subcategory"
          />
        </div>

        {/* Sort By Dropdown */}
        <div className="min-w-[130px] flex-[0_1_130px]">
          <Select
            name="sortBy"
            value={filters.sortBy}
            onChange={handleInputChange}
            options={[
              { value: "created_at", label: "Default" },
              { value: "name", label: "Name" },
              { value: "price", label: "Price" },
              { value: "stock", label: "Stock" },
            ]}
            placeholder="Sort by..."
          />
        </div>

        {/* Sort Order Dropdown */}
        <div className="min-w-[150px] flex-[0_1_150px]">
          <Select
            name="sortOrder"
            value={filters.sortOrder}
            onChange={handleInputChange}
            options={[
              { value: "desc", label: "Descending" },
              { value: "asc", label: "Ascending" },
            ]}
            placeholder="Order by..."
          />
        </div>
      </div>

      <div className="mt-1 flex min-h-8 flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-1">
        <div className="flex items-center">
          <label className="flex items-center space-x-2 cursor-pointer">
            <input
              type="checkbox"
              name="hide_out_of_stock"
              checked={filters.hide_out_of_stock}
              onChange={handleCheckboxChange}
              className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span className="text-sm text-gray-700">Hide out of stock</span>
          </label>
        </div>
        <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
          {onPageSizeChange && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-gray-600 sm:text-sm">
                Products per page
              </span>
              <div className="flex overflow-hidden rounded-md border border-gray-300">
                {[12, 24, 48].map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => onPageSizeChange(size)}
                    aria-pressed={pageSize === size}
                    className={`px-2.5 py-1.5 text-sm font-medium ${
                      pageSize === size
                        ? "bg-indigo-600 text-white"
                        : "bg-white text-gray-700 hover:bg-gray-100"
                    }`}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>
          )}
          <button
            onClick={handleReset}
            className="rounded-md bg-gray-200 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-300"
          >
            Reset
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProductFilter;
