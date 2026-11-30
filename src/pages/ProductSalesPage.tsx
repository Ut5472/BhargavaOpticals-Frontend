import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, CircleDollarSign, RefreshCw, X } from "lucide-react";
import { apiRequest } from "../services/api";
import type { InventoryCategoryKey } from "./InventoryPage";
import "./SalesPage.css";
import "./ProductSalesPage.css";

type ProductSalesItem = {
    productId: number;
    barcode: string;
    brand: string;
    productName: string;
    frameCategory?: string | null;
    frameType?: string | null;
    modelNumber?: string | null;
    colour?: string | null;
    warrantyMonths?: number | null;
    quantitySold: number;
    saleCount: number;
    grossSales: number;
};

type FrameFilters = {
    barcode: string;
    frameCategory: string;
    brand: string;
    frameType: string;
    modelNumber: string;
    colour: string;
    warrantyMonths: string;
};

type SalesDateRange = {
    startDate: string;
    endDate: string;
};

type ProductSalesResponse = {
    products: ProductSalesItem[];
};

type ProductSalesPageProps = {
    category: InventoryCategoryKey;
};

const PAGE_SIZE = 10;

const categoryTitles: Record<InventoryCategoryKey, string> = {
    frames: "Frames sold",
    lenses: "Lenses sold",
    "spec-boxes": "Spec boxes sold",
    "contact-lenses": "Contact lenses sold",
    "lens-cleaning-sprays": "Lens cleaning sprays sold",
};

const currency = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
});

function emptyFrameFilters(): FrameFilters {
    return {
        barcode: "",
        frameCategory: "",
        brand: "",
        frameType: "",
        modelNumber: "",
        colour: "",
        warrantyMonths: "",
    };
}

function distinctValues(values: Array<string | null | undefined>) {
    return [...new Set(
        values
            .map((value) => value?.trim())
            .filter((value): value is string => Boolean(value)),
    )].sort((left, right) => left.localeCompare(right));
}

function formatFrameCategory(value: string | null | undefined) {
    if (!value) return "—";
    const normalized = value.trim().toLowerCase().replace(/[_-]+/g, " ");
    if (normalized === "optical" || normalized === "optical frame") {
        return "Optical frame";
    }
    if (normalized === "sunglass" || normalized === "sunglasses") {
        return "Sunglass";
    }
    return value;
}

export default function ProductSalesPage({ category }: ProductSalesPageProps) {
    const navigate = useNavigate();
    const [products, setProducts] = useState<ProductSalesItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [filterError, setFilterError] = useState("");
    const [refreshKey, setRefreshKey] = useState(0);
    const [currentPage, setCurrentPage] = useState(1);
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [appliedDateRange, setAppliedDateRange] = useState<SalesDateRange | null>(null);
    const [frameFilters, setFrameFilters] = useState<FrameFilters>(emptyFrameFilters);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError("");
        setProducts([]);
        setCurrentPage(1);

        const query = new URLSearchParams();
        if (appliedDateRange) {
            query.set("startDate", appliedDateRange.startDate);
            query.set("endDate", appliedDateRange.endDate);
        }
        const queryString = query.toString();

        apiRequest<ProductSalesResponse>(
            `/sales/products/${category}${queryString ? `?${queryString}` : ""}`,
            {
                signal: controller.signal,
            },
        )
            .then((response) => {
                if (!response || !Array.isArray(response.products)) {
                    throw new Error("The product sales response has an invalid format.");
                }
                setProducts(response.products);
            })
            .catch((requestError: unknown) => {
                if (controller.signal.aborted) return;
                setError(
                    requestError instanceof Error
                        ? requestError.message
                        : "Unable to load product sales.",
                );
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });

        return () => controller.abort();
    }, [category, refreshKey, appliedDateRange]);

    const applyDateFilter = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setFilterError("");

        if (Boolean(startDate) !== Boolean(endDate)) {
            setFilterError("Choose both a start date and an end date, or leave both empty.");
            return;
        }
        if (startDate && endDate && startDate > endDate) {
            setFilterError("Start date must be on or before the end date.");
            return;
        }

        setCurrentPage(1);
        setFrameFilters(emptyFrameFilters());
        setAppliedDateRange(
            startDate && endDate ? { startDate, endDate } : null,
        );
    };

    const clearDateFilter = () => {
        setStartDate("");
        setEndDate("");
        setFilterError("");
        setCurrentPage(1);
        setAppliedDateRange(null);
    };

    const frameFilterOptions = useMemo(
        () => ({
            barcode: distinctValues(products.map((product) => product.barcode)),
            frameCategory: distinctValues(products.map((product) => product.frameCategory)),
            brand: distinctValues(products.map((product) => product.brand)),
            frameType: distinctValues(products.map((product) => product.frameType)),
            modelNumber: distinctValues(products.map((product) => product.modelNumber)),
            colour: distinctValues(products.map((product) => product.colour)),
            warrantyMonths: distinctValues(
                products.map((product) =>
                    product.warrantyMonths == null ? null : `${product.warrantyMonths}`,
                ),
            ),
        }),
        [products],
    );
    const filteredProducts = useMemo(() => {
        if (category !== "frames") return products;

        return products.filter((product) =>
            (Object.keys(frameFilters) as Array<keyof FrameFilters>).every((field) => {
                const selectedValue = frameFilters[field];
                if (!selectedValue) return true;
                const rawProductValue = product[field];
                const productValue = rawProductValue == null
                    ? undefined
                    : String(rawProductValue).trim().toLocaleLowerCase();
                return productValue === selectedValue.toLocaleLowerCase();
            }),
        );
    }, [category, frameFilters, products]);
    const pageCount = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
    const pageProducts = useMemo(
        () =>
            filteredProducts.slice(
                (currentPage - 1) * PAGE_SIZE,
                currentPage * PAGE_SIZE,
            ),
        [currentPage, filteredProducts],
    );

    useEffect(() => {
        setCurrentPage((page) => Math.min(page, pageCount));
    }, [pageCount]);

    const totalUnitsSold = filteredProducts.reduce((sum, product) => sum + product.quantitySold, 0);
    const totalRevenue = filteredProducts.reduce((sum, product) => sum + product.grossSales, 0);
    const firstItem = filteredProducts.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
    const lastItem = Math.min(currentPage * PAGE_SIZE, filteredProducts.length);

    const updateFrameFilter = (field: keyof FrameFilters, value: string) => {
        setFrameFilters((current) => ({ ...current, [field]: value }));
        setCurrentPage(1);
    };
    const frameFilterDefinitions: Array<{
        field: keyof FrameFilters;
        label: string;
        placeholder: string;
        options: string[];
    }> = [
        {
            field: "barcode",
            label: "Barcode",
            placeholder: "All barcodes",
            options: frameFilterOptions.barcode,
        },
        {
            field: "frameCategory",
            label: "Frame category",
            placeholder: "All frame categories",
            options: frameFilterOptions.frameCategory,
        },
        { field: "brand", label: "Brand", placeholder: "All brands", options: frameFilterOptions.brand },
        { field: "frameType", label: "Frame type", placeholder: "All frame types", options: frameFilterOptions.frameType },
        { field: "modelNumber", label: "Model number", placeholder: "All model numbers", options: frameFilterOptions.modelNumber },
        { field: "colour", label: "Colour", placeholder: "All colours", options: frameFilterOptions.colour },
        {
            field: "warrantyMonths",
            label: "Warranty (months)",
            placeholder: "All warranty periods",
            options: frameFilterOptions.warrantyMonths,
        },
    ];

    return (
        <main className="sales-page product-sales-page">
            <header className="sales-header">
                <div>
                    <span className="sales-eyebrow">STORE REPORTS / PRODUCT-WISE SALES</span>
                    <h1>{categoryTitles[category]}</h1>
                    <p>Products sold, units, and revenue for this category.</p>
                </div>
                <div className="sales-header-actions">
                    <button
                        className="sales-secondary-button"
                        type="button"
                        onClick={() => navigate("/product-sales")}
                    >
                        <ArrowLeft size={16} /> Product categories
                    </button>
                    <button
                        className="sales-primary-button"
                        type="button"
                        onClick={() => setRefreshKey((key) => key + 1)}
                        disabled={loading}
                    >
                        <RefreshCw size={15} /> Refresh
                    </button>
                </div>
            </header>

            <form className="product-sales-date-filter" onSubmit={applyDateFilter}>
                <div className="product-sales-date-filter-copy">
                    <strong>Filter by sale date</strong>
                    <span>Choose an inclusive date range to total units sold per product.</span>
                </div>
                <label>
                    From
                    <input
                        type="date"
                        value={startDate}
                        max={endDate || undefined}
                        onChange={(event) => setStartDate(event.target.value)}
                    />
                </label>
                <label>
                    To
                    <input
                        type="date"
                        value={endDate}
                        min={startDate || undefined}
                        onChange={(event) => setEndDate(event.target.value)}
                    />
                </label>
                <div className="product-sales-date-filter-actions">
                    <button className="sales-primary-button" type="submit" disabled={loading}>
                        Apply
                    </button>
                    <button
                        className="sales-secondary-button"
                        type="button"
                        onClick={clearDateFilter}
                        disabled={loading && !appliedDateRange && !startDate && !endDate}
                    >
                        Clear
                    </button>
                </div>
                {filterError && (
                    <p className="product-sales-filter-error" role="alert">{filterError}</p>
                )}
            </form>

            {category === "frames" && (
                <section className="product-sales-frame-filters" aria-label="Frame filters">
                    <div className="product-sales-frame-filters-heading">
                        <div>
                            <strong>Frame details</strong>
                            <span>Filter using values returned for the selected date range.</span>
                        </div>
                        <button
                            className="sales-secondary-button"
                            type="button"
                            onClick={() => {
                                setFrameFilters(emptyFrameFilters());
                                setCurrentPage(1);
                            }}
                        >
                            Clear filters
                        </button>
                    </div>
                    <div className="product-sales-frame-filter-grid">
                        {frameFilterDefinitions.map(({ field, label, placeholder, options }) => (
                            <label key={field}>
                                {label}
                                <select
                                    value={frameFilters[field]}
                                    onChange={(event) => updateFrameFilter(field, event.target.value)}
                                >
                                    <option value="">{placeholder}</option>
                                    {options.map((option) => (
                                        <option key={option} value={option}>
                                            {field === "frameCategory"
                                                ? formatFrameCategory(option)
                                                : option}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        ))}
                    </div>
                </section>
            )}

            {error && (
                <div className="sales-notice sales-notice-error" role="alert">
                    <span>{error}</span>
                    <button type="button" aria-label="Dismiss error" onClick={() => setError("")}>
                        <X size={16} />
                    </button>
                </div>
            )}

            <section className="product-sales-summary" aria-label="Sales totals">
                <article>
                    <span>Products matching filters</span>
                    <strong>{filteredProducts.length}</strong>
                </article>
                <article>
                    <span>Units sold</span>
                    <strong>{totalUnitsSold.toLocaleString("en-IN")}</strong>
                </article>
                <article>
                    <span>Total revenue</span>
                    <strong>{currency.format(totalRevenue)}</strong>
                </article>
            </section>

            <section className="sales-panel">
                <div className="sales-panel-heading">
                    <div>
                        <h2><CircleDollarSign size={17} /> Sales by product</h2>
                        <p>
                            {loading
                                ? "Loading product sales…"
                                : `${filteredProducts.length} distinct ${filteredProducts.length === 1 ? "product" : "products"} sold`}
                        </p>
                    </div>
                </div>

                {loading ? (
                    <div className="sales-empty">Loading product sales…</div>
                ) : error && products.length === 0 ? null : filteredProducts.length === 0 ? (
                    <div className="sales-empty">
                        {products.length === 0
                            ? "No sold products found in this category."
                            : "No products match the selected frame filters."}
                    </div>
                ) : (
                    <>
                        <div className="sales-table-scroll">
                            <table className="sales-table product-sales-table">
                                <thead>
                                    <tr>
                                        <th>Product</th>
                                        {category === "frames" && (
                                            <>
                                                <th>Frame category</th>
                                                <th>Frame type</th>
                                                <th>Model number</th>
                                                <th>Colour</th>
                                                <th>Warranty (months)</th>
                                            </>
                                        )}
                                        <th>Barcode</th>
                                        <th>Brand</th>
                                        <th>Units sold</th>
                                        <th>Sales / orders</th>
                                        <th>Revenue</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {pageProducts.map((product) => (
                                        <tr key={product.productId}>
                                            <td><strong>{product.productName}</strong></td>
                                            {category === "frames" && (
                                                <>
                                                    <td>{formatFrameCategory(product.frameCategory)}</td>
                                                    <td>{product.frameType || "—"}</td>
                                                    <td>{product.modelNumber || "—"}</td>
                                                    <td>{product.colour || "—"}</td>
                                                    <td>
                                                        {product.warrantyMonths == null
                                                            ? "—"
                                                            : `${product.warrantyMonths} months`}
                                                    </td>
                                                </>
                                            )}
                                            <td>{product.barcode || "—"}</td>
                                            <td>{product.brand || "—"}</td>
                                            <td>{product.quantitySold.toLocaleString("en-IN")}</td>
                                            <td>{product.saleCount.toLocaleString("en-IN")}</td>
                                            <td>{currency.format(product.grossSales)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        <div className="product-sales-pagination" aria-label="Product sales pagination">
                            <span>
                                Showing {firstItem}–{lastItem} of {filteredProducts.length} products
                            </span>
                            <div>
                                <button
                                    type="button"
                                    disabled={currentPage <= 1}
                                    onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                                >
                                    Previous
                                </button>
                                <span>Page {currentPage} of {pageCount}</span>
                                <button
                                    type="button"
                                    disabled={currentPage >= pageCount}
                                    onClick={() => setCurrentPage((page) => Math.min(pageCount, page + 1))}
                                >
                                    Next
                                </button>
                            </div>
                        </div>
                    </>
                )}
            </section>
        </main>
    );
}
