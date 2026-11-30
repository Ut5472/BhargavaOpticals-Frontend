import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
    ArrowLeft,
    CalendarClock,
    Pencil,
    RefreshCw,
    Save,
    ShoppingBag,
    X,
} from "lucide-react";
import { apiRequest } from "../services/api";
import "./OrderManagementPage.css";

const ORDER_STATUSES = [
    "DRAFT",
    "MAKING_IN_PROGRESS",
    "READY_FOR_PICKUP",
    "DELIVERED",
    "CANCELLED",
] as const;

type OrderStatus = (typeof ORDER_STATUSES)[number];

type OrderPair = {
    id: string;
    personName: string;
    frame?: string | null;
    lens?: string | null;
    deliveryDate: string | null;
};

type ManagedOrder = {
    orderId: string;
    deliverySlipId?: string | null;
    createdAt: string;
    customerName: string;
    contactNumber: string;
    status: OrderStatus;
    total: number;
    notes: string;
    pairs: OrderPair[];
};

type OrdersResponse = {
    sales: ManagedOrder[];
};

type OrderEditForm = {
    customerName: string;
    contactNumber: string;
    status: OrderStatus;
    notes: string;
    pairs: Array<{
        id: string;
        frame: string;
        lens: string;
        deliveryDate: string;
    }>;
};

const currency = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
});

const statusLabels: Record<OrderStatus, string> = {
    DRAFT: "Draft",
    MAKING_IN_PROGRESS: "In workshop",
    READY_FOR_PICKUP: "Ready for pickup",
    DELIVERED: "Delivered",
    CANCELLED: "Cancelled",
};

function toLocalDateTime(value: string | null) {
    if (!value) return "";
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) {
        return value.slice(0, 16);
    }

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
        .toISOString()
        .slice(0, 16);
}

function displayDateTime(value: string | null) {
    if (!value) return "Not scheduled";
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? "Date unavailable"
        : date.toLocaleString("en-IN", {
              dateStyle: "medium",
              timeStyle: "short",
          });
}

function nextDeliveryDate(order: ManagedOrder) {
    const dates = order.pairs
        .map((pair) => pair.deliveryDate)
        .filter((value): value is string => Boolean(value))
        .sort((left, right) => new Date(left).getTime() - new Date(right).getTime());
    return dates[0] ?? null;
}

function orderItemsSummary(order: ManagedOrder) {
    const items = order.pairs
        .map((pair) => [pair.frame, pair.lens].filter(Boolean).join(" + "))
        .filter(Boolean);
    return items.length > 0 ? items.join(", ") : `${order.pairs.length} pair(s)`;
}

export default function OrderManagementPage() {
    const navigate = useNavigate();
    const [orders, setOrders] = useState<ManagedOrder[]>([]);
    const [loading, setLoading] = useState(true);
    const [savingOrderId, setSavingOrderId] = useState<string | null>(null);
    const [refreshKey, setRefreshKey] = useState(0);
    const [error, setError] = useState("");
    const [editingOrder, setEditingOrder] = useState<ManagedOrder | null>(null);
    const [editForm, setEditForm] = useState<OrderEditForm | null>(null);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError("");

        apiRequest<OrdersResponse>("/orders", { signal: controller.signal })
            .then((response) => {
                if (
                    !response ||
                    !Array.isArray(response.sales) ||
                    response.sales.some((order) => !Array.isArray(order.pairs))
                ) {
                    throw new Error("The orders response has an invalid format.");
                }
                setOrders(response.sales);
            })
            .catch((requestError: unknown) => {
                if (controller.signal.aborted) return;
                setError(
                    requestError instanceof Error
                        ? requestError.message
                        : "Unable to load orders.",
                );
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });

        return () => controller.abort();
    }, [refreshKey]);

    const beginEditing = (order: ManagedOrder) => {
        setEditingOrder(order);
        setEditForm({
            customerName: order.customerName,
            contactNumber: order.contactNumber,
            status: order.status,
            notes: order.notes ?? "",
            pairs: order.pairs.map((pair) => ({
                id: pair.id,
                frame: pair.frame ?? "",
                lens: pair.lens ?? "",
                deliveryDate: toLocalDateTime(pair.deliveryDate),
            })),
        });
        setError("");
    };

    const saveOrder = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!editingOrder || !editForm) return;

        setError("");
        setSavingOrderId(editingOrder.orderId);
        try {
            await apiRequest<void>(
                `/orders/${encodeURIComponent(editingOrder.orderId)}`,
                {
                    method: "PATCH",
                    body: JSON.stringify(editForm),
                },
            );
            setEditingOrder(null);
            setEditForm(null);
            setRefreshKey((key) => key + 1);
        } catch (requestError) {
            setError(
                requestError instanceof Error
                    ? requestError.message
                    : "Unable to update this order.",
            );
        } finally {
            setSavingOrderId(null);
        }
    };

    const cancelOrder = async (order: ManagedOrder) => {
        if (!window.confirm(`Cancel order ${order.orderId} for ${order.customerName}?`)) {
            return;
        }

        setError("");
        setSavingOrderId(order.orderId);
        try {
            await apiRequest<void>(
                `/orders/${encodeURIComponent(order.orderId)}`,
                {
                    method: "PATCH",
                    body: JSON.stringify({ status: "CANCELLED" }),
                },
            );
            setOrders((current) =>
                current.map((entry) =>
                    entry.orderId === order.orderId
                        ? { ...entry, status: "CANCELLED" }
                        : entry,
                ),
            );
        } catch (requestError) {
            setError(
                requestError instanceof Error
                    ? requestError.message
                    : "Unable to cancel this order.",
            );
        } finally {
            setSavingOrderId(null);
        }
    };

    const refreshOrders = () => {
        setError("");
        setRefreshKey((key) => key + 1);
    };

    return (
        <main className="order-management-page">
            <div className="order-management-container">
                <header className="order-management-header">
                    <div>
                        <button
                            className="order-management-back"
                            type="button"
                            onClick={() => navigate("/dashboard")}
                        >
                            <ArrowLeft size={16} /> Back to Dashboard
                        </button>
                        <span className="order-management-eyebrow">STORE WORKSPACE / ORDERS</span>
                        <h1>Orders &amp; Deliveries</h1>
                        <p>Update order details, delivery schedules, and statuses.</p>
                    </div>
                    <button
                        className="order-management-refresh"
                        type="button"
                        onClick={refreshOrders}
                        disabled={loading}
                    >
                        <RefreshCw size={16} /> Refresh orders
                    </button>
                </header>

                {error && (
                    <div className="order-management-error" role="alert">
                        <span>{error}</span>
                        <button type="button" aria-label="Dismiss error" onClick={() => setError("")}>
                            <X size={16} />
                        </button>
                    </div>
                )}

                <section className="order-management-panel">
                    <div className="order-management-panel-heading">
                        <div>
                            <h2><ShoppingBag size={18} /> Order list</h2>
                            <p>{loading ? "Loading orders…" : `${orders.length} order(s)`}</p>
                        </div>
                    </div>

                    {loading ? (
                        <div className="order-management-empty">Loading orders…</div>
                    ) : orders.length === 0 && !error ? (
                        <div className="order-management-empty">No orders found.</div>
                    ) : orders.length > 0 ? (
                        <div className="order-management-table-wrap">
                            <table className="order-management-table">
                                <thead>
                                    <tr>
                                        <th>Order</th>
                                        <th>Customer</th>
                                        <th>Products</th>
                                        <th>Next delivery</th>
                                        <th>Total</th>
                                        <th>Status</th>
                                        <th>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {orders.map((order) => (
                                        <tr key={order.orderId}>
                                            <td>
                                                <strong>{order.orderId}</strong>
                                                {order.deliverySlipId && (
                                                    <small>Slip {order.deliverySlipId}</small>
                                                )}
                                            </td>
                                            <td>
                                                <strong>{order.customerName}</strong>
                                                <small>{order.contactNumber}</small>
                                            </td>
                                            <td className="order-management-products">
                                                {orderItemsSummary(order)}
                                            </td>
                                            <td>{displayDateTime(nextDeliveryDate(order))}</td>
                                            <td>{currency.format(order.total)}</td>
                                            <td>
                                                <span className={`order-management-status ${order.status.toLowerCase()}`}>
                                                    {statusLabels[order.status] ?? order.status}
                                                </span>
                                            </td>
                                            <td>
                                                <div className="order-management-actions">
                                                    <button
                                                        type="button"
                                                        aria-label={`Edit order ${order.orderId}`}
                                                        title="Edit order"
                                                        disabled={
                                                            savingOrderId !== null ||
                                                            order.status === "CANCELLED"
                                                        }
                                                        onClick={() => beginEditing(order)}
                                                    >
                                                        <Pencil size={15} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        aria-label={`Cancel order ${order.orderId}`}
                                                        title="Cancel order"
                                                        disabled={
                                                            savingOrderId !== null ||
                                                            order.status === "CANCELLED" ||
                                                            order.status === "DELIVERED"
                                                        }
                                                        onClick={() => void cancelOrder(order)}
                                                    >
                                                        <X size={15} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : null}
                </section>
            </div>

            {editingOrder && editForm && (
                <div className="order-management-modal-backdrop" role="presentation">
                    <section
                        className="order-management-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="order-edit-heading"
                    >
                        <div className="order-management-modal-heading">
                            <div>
                                <span className="order-management-eyebrow">ORDER {editingOrder.orderId}</span>
                                <h2 id="order-edit-heading">Edit order</h2>
                            </div>
                            <button
                                type="button"
                                aria-label="Close edit order"
                                disabled={savingOrderId !== null}
                                onClick={() => {
                                    setEditingOrder(null);
                                    setEditForm(null);
                                    setError("");
                                }}
                            >
                                <X size={19} />
                            </button>
                        </div>

                        <form className="order-management-form" onSubmit={saveOrder}>
                            <label>
                                Customer name
                                <input
                                    required
                                    value={editForm.customerName}
                                    onChange={(event) =>
                                        setEditForm((current) =>
                                            current
                                                ? { ...current, customerName: event.target.value }
                                                : current,
                                        )
                                    }
                                />
                            </label>
                            <label>
                                Contact number
                                <input
                                    required
                                    type="tel"
                                    value={editForm.contactNumber}
                                    onChange={(event) =>
                                        setEditForm((current) =>
                                            current
                                                ? { ...current, contactNumber: event.target.value }
                                                : current,
                                        )
                                    }
                                />
                            </label>
                            <label>
                                Order status
                                <select
                                    value={editForm.status}
                                    onChange={(event) => {
                                        const nextStatus = ORDER_STATUSES.find(
                                            (status) => status === event.target.value,
                                        );
                                        if (nextStatus) {
                                            setEditForm((current) =>
                                                current
                                                    ? { ...current, status: nextStatus }
                                                    : current,
                                            );
                                        }
                                    }}
                                >
                                    {ORDER_STATUSES.map((status) => (
                                        <option key={status} value={status}>
                                            {statusLabels[status]}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <label className="order-management-notes">
                                Notes
                                <textarea
                                    rows={3}
                                    value={editForm.notes}
                                    onChange={(event) =>
                                        setEditForm((current) =>
                                            current
                                                ? { ...current, notes: event.target.value }
                                                : current,
                                        )
                                    }
                                />
                            </label>

                            <div className="order-delivery-schedules">
                                <h3><CalendarClock size={17} /> Order items and delivery schedule</h3>
                                {editingOrder.pairs.map((pair, index) => (
                                    <div className="order-management-pair" key={pair.id}>
                                        <strong>{pair.personName || `Pair ${index + 1}`}</strong>
                                        <label>
                                            Frame / product
                                            <input
                                                value={
                                                    editForm.pairs.find((entry) => entry.id === pair.id)
                                                        ?.frame ?? ""
                                                }
                                                onChange={(event) =>
                                                    setEditForm((current) =>
                                                        current
                                                            ? {
                                                                  ...current,
                                                                  pairs: current.pairs.map((entry) =>
                                                                      entry.id === pair.id
                                                                          ? { ...entry, frame: event.target.value }
                                                                          : entry,
                                                                  ),
                                                              }
                                                            : current,
                                                    )
                                                }
                                            />
                                        </label>
                                        <label>
                                            Lens / product
                                            <input
                                                value={
                                                    editForm.pairs.find((entry) => entry.id === pair.id)
                                                        ?.lens ?? ""
                                                }
                                                onChange={(event) =>
                                                    setEditForm((current) =>
                                                        current
                                                            ? {
                                                                  ...current,
                                                                  pairs: current.pairs.map((entry) =>
                                                                      entry.id === pair.id
                                                                          ? { ...entry, lens: event.target.value }
                                                                          : entry,
                                                                  ),
                                                              }
                                                            : current,
                                                    )
                                                }
                                            />
                                        </label>
                                        <label>
                                            Estimated delivery time
                                            <input
                                                type="datetime-local"
                                                value={
                                                    editForm.pairs.find((entry) => entry.id === pair.id)
                                                        ?.deliveryDate ?? ""
                                                }
                                                onChange={(event) =>
                                                    setEditForm((current) =>
                                                        current
                                                            ? {
                                                                  ...current,
                                                                  pairs: current.pairs.map((entry) =>
                                                                      entry.id === pair.id
                                                                          ? {
                                                                                ...entry,
                                                                                deliveryDate: event.target.value,
                                                                            }
                                                                          : entry,
                                                                  ),
                                                              }
                                                            : current,
                                                    )
                                                }
                                            />
                                        </label>
                                    </div>
                                ))}
                                {editingOrder.pairs.length === 0 && (
                                    <p>No pair-level delivery schedule is available for this order.</p>
                                )}
                            </div>

                            {error && <div className="order-management-error" role="alert">{error}</div>}

                            <div className="order-management-form-actions">
                                <button
                                    type="button"
                                    className="order-management-cancel-button"
                                    disabled={savingOrderId !== null}
                                    onClick={() => {
                                        setEditingOrder(null);
                                        setEditForm(null);
                                        setError("");
                                    }}
                                >
                                    Close
                                </button>
                                <button
                                    type="submit"
                                    className="order-management-save-button"
                                    disabled={savingOrderId !== null}
                                >
                                    <Save size={16} />
                                    {savingOrderId ? "Saving..." : "Save Changes"}
                                </button>
                            </div>
                        </form>
                    </section>
                </div>
            )}
        </main>
    );
}
