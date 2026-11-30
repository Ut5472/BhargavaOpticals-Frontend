import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
    ArrowLeft,
    BarChart3,
    CircleDollarSign,
    Package,
    RefreshCw,
    ShoppingBag,
    TrendingUp,
} from "lucide-react";
import {
    CartesianGrid,
    Cell,
    Legend,
    Line,
    LineChart,
    Pie,
    PieChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";
import { apiRequest } from "../services/api";
import "./ShopAnalyticsPage.css";

type Period = "today" | "week" | "month" | "year" | "custom";
type DateRange = { startDate: string; endDate: string };

type Order = {
    orderId: string;
    createdAt: string;
    status: string;
    total: number;
};

type OrdersResponse = { sales: Order[] };

type ProductSale = {
    productId: number;
    barcode: string;
    brand: string;
    productName: string;
    quantitySold: number;
    saleCount: number;
    grossSales: number;
    frameCategory?: string | null;
};

type ProductSalesResponse = { products: ProductSale[] };

type AnalyticsProduct = ProductSale & {
    category: string;
    categoryLabel: string;
    group: string;
};

type AnalyticsData = {
    orders: Order[];
    products: AnalyticsProduct[];
};

const categoryEndpoints = [
    { key: "frames", label: "Frames", group: "Frames" },
    { key: "lenses", label: "Lenses", group: "Lenses" },
    { key: "spec-boxes", label: "Spec boxes", group: "Accessories" },
    { key: "contact-lenses", label: "Contact lenses", group: "Accessories" },
    { key: "lens-cleaning-sprays", label: "Lens cleaning sprays", group: "Accessories" },
] as const;

const chartColours = ["#2563eb", "#8b5cf6", "#10b981"];
const currency = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
});

function localDateString(date: Date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function parseLocalDate(value: string) {
    const [year, month, day] = value.split("-").map(Number);
    return new Date(year, month - 1, day);
}

function getPresetRange(period: Exclude<Period, "custom">, today = new Date()): DateRange {
    const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const start = new Date(end);

    if (period === "week") {
        const daysSinceMonday = (end.getDay() + 6) % 7;
        start.setDate(end.getDate() - daysSinceMonday);
    } else if (period === "month") {
        start.setDate(1);
    } else if (period === "year") {
        start.setMonth(0, 1);
    }

    return { startDate: localDateString(start), endDate: localDateString(end) };
}

function dateLabel(date: Date, includeYear: boolean) {
    return date.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        ...(includeYear ? { year: "2-digit" } : {}),
    });
}

function isWithinRange(value: string, range: DateRange) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return false;
    const day = localDateString(date);
    return day >= range.startDate && day <= range.endDate;
}

function createTrendData(orders: Order[], range: DateRange) {
    const totalsByDate = new Map<string, number>();
    for (const order of orders) {
        if (order.status.toUpperCase() === "CANCELLED" || !isWithinRange(order.createdAt, range)) {
            continue;
        }
        const key = localDateString(new Date(order.createdAt));
        totalsByDate.set(key, (totalsByDate.get(key) ?? 0) + order.total);
    }

    const start = parseLocalDate(range.startDate);
    const end = parseLocalDate(range.endDate);
    const includeYear = start.getFullYear() !== end.getFullYear();
    const trend: Array<{ date: string; label: string; revenue: number }> = [];
    for (const day = new Date(start); day <= end; day.setDate(day.getDate() + 1)) {
        const key = localDateString(day);
        trend.push({
            date: key,
            label: dateLabel(day, includeYear),
            revenue: totalsByDate.get(key) ?? 0,
        });
    }
    return trend;
}

export default function ShopAnalyticsPage() {
    const navigate = useNavigate();
    const today = localDateString(new Date());
    const [period, setPeriod] = useState<Period>("today");
    const [customStartDate, setCustomStartDate] = useState(getPresetRange("month").startDate);
    const [customEndDate, setCustomEndDate] = useState(today);
    const [appliedCustomRange, setAppliedCustomRange] = useState<DateRange | null>(null);
    const [filterError, setFilterError] = useState("");
    const [loadedResult, setLoadedResult] = useState<{
        key: string;
        data: AnalyticsData;
    } | null>(null);
    const [requestFailure, setRequestFailure] = useState<{
        key: string;
        message: string;
    } | null>(null);
    const [refreshKey, setRefreshKey] = useState(0);

    const dateRange = useMemo(
        () => period === "custom" ? appliedCustomRange : getPresetRange(period),
        [appliedCustomRange, period],
    );
    const requestKey = dateRange
        ? `${dateRange.startDate}:${dateRange.endDate}:${refreshKey}`
        : null;
    const data = loadedResult?.key === requestKey ? loadedResult.data : null;
    const error = requestFailure?.key === requestKey ? requestFailure.message : "";
    const loading = Boolean(requestKey) && data === null && error === "";

    useEffect(() => {
        if (!dateRange || !requestKey) return;

        const controller = new AbortController();
        const query = new URLSearchParams({
            startDate: dateRange.startDate,
            endDate: dateRange.endDate,
        });
        const productRequests = categoryEndpoints.map(async (category) => {
            const response = await apiRequest<ProductSalesResponse>(
                `/sales/products/${category.key}?${query.toString()}`,
                { signal: controller.signal },
            );
            if (!response || !Array.isArray(response.products)) {
                throw new Error(`The ${category.label.toLowerCase()} sales response is invalid.`);
            }
            return response.products.map((product) => ({
                ...product,
                category: category.key,
                categoryLabel: category.label,
                group: category.group,
            }));
        });

        Promise.all([
            apiRequest<OrdersResponse>("/orders", { signal: controller.signal }),
            Promise.all(productRequests),
        ])
            .then(([ordersResponse, productGroups]) => {
                if (!ordersResponse || !Array.isArray(ordersResponse.sales)) {
                    throw new Error("The orders response has an invalid format.");
                }
                setLoadedResult({
                    key: requestKey,
                    data: {
                        orders: ordersResponse.sales,
                        products: productGroups.flat(),
                    },
                });
            })
            .catch((requestError: unknown) => {
                if (!controller.signal.aborted) {
                    setRequestFailure({
                        key: requestKey,
                        message: requestError instanceof Error
                            ? requestError.message
                            : "Unable to load shop analytics.",
                    });
                }
            });

        return () => controller.abort();
    }, [dateRange, requestKey]);

    const applyCustomRange = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setFilterError("");
        if (!customStartDate || !customEndDate) {
            setFilterError("Choose both dates for a custom range.");
            return;
        }
        if (customStartDate > customEndDate) {
            setFilterError("Start date must be on or before the end date.");
            return;
        }
        setAppliedCustomRange({
            startDate: customStartDate,
            endDate: customEndDate,
        });
    };

    const activeOrders = useMemo(
        () =>
            (data?.orders ?? []).filter(
                (order) =>
                    order.status.toUpperCase() !== "CANCELLED" &&
                    dateRange !== null &&
                    isWithinRange(order.createdAt, dateRange),
            ),
        [data, dateRange],
    );
    const totalSales = activeOrders.reduce((sum, order) => sum + order.total, 0);
    const averageOrder = activeOrders.length === 0 ? 0 : totalSales / activeOrders.length;
    const unitsSold = (data?.products ?? []).reduce(
        (sum, product) => sum + product.quantitySold,
        0,
    );

    const categorySales = useMemo(() => {
        const amounts = new Map<string, number>([
            ["Frames", 0],
            ["Lenses", 0],
            ["Accessories", 0],
        ]);
        for (const product of data?.products ?? []) {
            amounts.set(
                product.group,
                (amounts.get(product.group) ?? 0) + product.grossSales,
            );
        }
        return [...amounts].map(([name, revenue]) => ({ name, revenue }));
    }, [data]);
    const trendData = useMemo(
        () => dateRange ? createTrendData(data?.orders ?? [], dateRange) : [],
        [data, dateRange],
    );
    const topProducts = useMemo(
        () =>
            [...(data?.products ?? [])]
                .sort((left, right) => right.grossSales - left.grossSales)
                .slice(0, 5),
        [data],
    );
    const periodLabel = period === "custom"
        ? appliedCustomRange
            ? `${appliedCustomRange.startDate} – ${appliedCustomRange.endDate}`
            : "Select custom dates"
        : period === "today"
            ? "Today"
            : period === "week"
                ? "This week"
                : period === "month"
                    ? "This month"
                    : "This year";
    const hasData = data !== null;

    return (
        <main className="shop-analytics-page">
            <header className="analytics-header">
                <button
                    className="analytics-back"
                    type="button"
                    onClick={() => navigate("/dashboard")}
                >
                    <ArrowLeft size={17} /> Dashboard
                </button>
                <div className="analytics-heading-row">
                    <div>
                        <span className="analytics-eyebrow">SHOP REPORTS</span>
                        <h1><BarChart3 size={27} /> Shop Data Analytics</h1>
                        <p>Sales performance, product mix, and revenue trends.</p>
                    </div>
                    <button
                        type="button"
                        className="analytics-refresh"
                        onClick={() => setRefreshKey((key) => key + 1)}
                        disabled={loading || !dateRange}
                    >
                        <RefreshCw size={15} /> Refresh
                    </button>
                </div>
            </header>

            <section className="analytics-filter-panel">
                <label className="analytics-period-select">
                    Sales period
                    <select
                        value={period}
                        onChange={(event) => {
                            setPeriod(event.target.value as Period);
                            setFilterError("");
                            if (event.target.value === "custom") {
                                setAppliedCustomRange(null);
                            }
                        }}
                    >
                        <option value="today">Today's sales</option>
                        <option value="week">This week</option>
                        <option value="month">This month</option>
                        <option value="year">Annual sales</option>
                        <option value="custom">Custom dates</option>
                    </select>
                </label>
                {period === "custom" && (
                    <form className="analytics-custom-dates" onSubmit={applyCustomRange}>
                        <label>
                            From
                            <input
                                type="date"
                                value={customStartDate}
                                max={customEndDate || today}
                                onChange={(event) => setCustomStartDate(event.target.value)}
                                required
                            />
                        </label>
                        <label>
                            To
                            <input
                                type="date"
                                value={customEndDate}
                                min={customStartDate || undefined}
                                max={today}
                                onChange={(event) => setCustomEndDate(event.target.value)}
                                required
                            />
                        </label>
                        <button className="analytics-apply-button" type="submit">
                            Apply dates
                        </button>
                    </form>
                )}
                {filterError && <p className="analytics-filter-error" role="alert">{filterError}</p>}
                <span className="analytics-period-label">{periodLabel}</span>
            </section>

            {error && <div className="analytics-error" role="alert">{error}</div>}

            {period === "custom" && !dateRange ? (
                <div className="analytics-empty">Choose a date range and apply it to view analytics.</div>
            ) : loading ? (
                <div className="analytics-empty">Loading shop analytics…</div>
            ) : error && !hasData ? (
                <div className="analytics-empty">Analytics could not be loaded.</div>
            ) : (
                <>
                    <section className="analytics-stat-grid" aria-label="Sales summary">
                        <article>
                            <span>Total sales</span>
                            <strong>{currency.format(totalSales)}</strong>
                            <small>{periodLabel}</small>
                            <CircleDollarSign className="analytics-stat-icon blue" size={20} />
                        </article>
                        <article>
                            <span>Orders</span>
                            <strong>{activeOrders.length.toLocaleString("en-IN")}</strong>
                            <small>Excludes cancelled orders</small>
                            <ShoppingBag className="analytics-stat-icon purple" size={20} />
                        </article>
                        <article>
                            <span>Items sold</span>
                            <strong>{unitsSold.toLocaleString("en-IN")}</strong>
                            <small>Across tracked product categories</small>
                            <Package className="analytics-stat-icon green" size={20} />
                        </article>
                        <article>
                            <span>Average order</span>
                            <strong>{currency.format(averageOrder)}</strong>
                            <small>Sales divided by orders</small>
                            <TrendingUp className="analytics-stat-icon orange" size={20} />
                        </article>
                    </section>

                    <section className="analytics-chart-grid">
                        <article className="analytics-panel">
                            <div className="analytics-panel-heading">
                                <div>
                                    <h2>Revenue by product group</h2>
                                    <p>Share of reported item revenue for {periodLabel.toLowerCase()}.</p>
                                </div>
                            </div>
                            {categorySales.every((item) => item.revenue === 0) ? (
                                <div className="analytics-chart-empty">No product revenue for this period.</div>
                            ) : (
                                <div className="analytics-donut-wrap">
                                    <ResponsiveContainer width="100%" height={300}>
                                        <PieChart>
                                            <Pie
                                                data={categorySales}
                                                dataKey="revenue"
                                                nameKey="name"
                                                innerRadius="58%"
                                                outerRadius="78%"
                                                paddingAngle={3}
                                            >
                                                {categorySales.map((item, index) => (
                                                    <Cell key={item.name} fill={chartColours[index % chartColours.length]} />
                                                ))}
                                            </Pie>
                                            <Tooltip formatter={(value) => currency.format(Number(value ?? 0))} />
                                            <Legend verticalAlign="bottom" />
                                        </PieChart>
                                    </ResponsiveContainer>
                                    <div className="analytics-donut-center">
                                        <span>Item revenue</span>
                                        <strong>{currency.format(categorySales.reduce((sum, item) => sum + item.revenue, 0))}</strong>
                                    </div>
                                </div>
                            )}
                        </article>

                        <article className="analytics-panel">
                            <div className="analytics-panel-heading">
                                <div>
                                    <h2>Sales trend</h2>
                                    <p>Order revenue by day for {periodLabel.toLowerCase()}.</p>
                                </div>
                            </div>
                            <div className="analytics-line-chart">
                                <ResponsiveContainer width="100%" height={300}>
                                    <LineChart data={trendData} margin={{ top: 8, right: 12, left: 8, bottom: 4 }}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                        <XAxis
                                            dataKey="label"
                                            minTickGap={20}
                                            tick={{ fontSize: 10 }}
                                        />
                                        <YAxis
                                            width={75}
                                            tick={{ fontSize: 10 }}
                                            tickFormatter={(value: number) => currency.format(value)}
                                        />
                                        <Tooltip
                                            labelFormatter={(_label, payload) =>
                                                payload?.[0]?.payload?.date ?? String(_label)
                                            }
                                            formatter={(value) => currency.format(Number(value ?? 0))}
                                        />
                                        <Line
                                            type="monotone"
                                            dataKey="revenue"
                                            name="Sales"
                                            stroke="#2563eb"
                                            strokeWidth={2.5}
                                            dot={false}
                                            activeDot={{ r: 5 }}
                                        />
                                    </LineChart>
                                </ResponsiveContainer>
                            </div>
                        </article>
                    </section>

                    <section className="analytics-panel analytics-products-panel">
                        <div className="analytics-panel-heading">
                            <div>
                                <h2>Top products by revenue</h2>
                                <p>Highest grossing products in the selected period.</p>
                            </div>
                        </div>
                        {topProducts.length === 0 ? (
                            <div className="analytics-chart-empty">No product sales found for this period.</div>
                        ) : (
                            <div className="analytics-table-scroll">
                                <table className="analytics-products-table">
                                    <thead>
                                        <tr>
                                            <th>Product</th>
                                            <th>Category</th>
                                            <th>Units sold</th>
                                            <th>Revenue</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {topProducts.map((product) => (
                                            <tr key={`${product.category}-${product.productId}`}>
                                                <td>
                                                    <strong>{product.productName}</strong>
                                                    {product.brand && <small>{product.brand}</small>}
                                                </td>
                                                <td>{product.categoryLabel}</td>
                                                <td>{product.quantitySold.toLocaleString("en-IN")}</td>
                                                <td>{currency.format(product.grossSales)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                </>
            )}
        </main>
    );
}
