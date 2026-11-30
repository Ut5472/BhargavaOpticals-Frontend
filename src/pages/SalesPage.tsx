import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, CircleDollarSign, Edit2, FileText, Save, X } from "lucide-react";
import { apiRequest } from "../services/api";
import "./SalesPage.css";

type Prescription = {
    prescriptionId: number;
    prescriptionType: string;
    testingTime: string;
    rightSphere: number | null;
    rightCylinder: number | null;
    rightAxis: number | null;
    rightAdd: number | null;
    leftSphere: number | null;
    leftCylinder: number | null;
    leftAxis: number | null;
    leftAdd: number | null;
    pupillaryDistance: number | null;
    notes: string | null;
};

type SalePair = {
    id: string;
    personName: string;
    frame?: string | null;
    lens?: string | null;
    prescription: Prescription | null;
};

type Sale = {
    orderId: string;
    createdAt: string;
    customerName: string;
    contactNumber: string;
    status: string;
    total: number;
    notes: string;
    pairs: SalePair[];
};

type SalesResponse = {
    sales: Sale[];
};

type EditSaleForm = Pick<Sale, "customerName" | "contactNumber" | "status" | "notes">;

const currency = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
});

function formatDate(value: string) {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? "Date unavailable"
        : date.toLocaleDateString("en-IN");
}

function displayValue(value: number | null) {
    return value === null ? "—" : value.toFixed(2);
}

export default function SalesPage() {
    const navigate = useNavigate();
    const [sales, setSales] = useState<Sale[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshKey, setRefreshKey] = useState(0);
    const [error, setError] = useState("");
    const [editingSale, setEditingSale] = useState<Sale | null>(null);
    const [editForm, setEditForm] = useState<EditSaleForm | null>(null);
    const [saving, setSaving] = useState(false);
    const [prescription, setPrescription] = useState<{
        personName: string;
        value: Prescription;
    } | null>(null);

    useEffect(() => {
        const controller = new AbortController();

        apiRequest<SalesResponse>("/orders", { signal: controller.signal })
            .then((response) => {
                if (!response || !Array.isArray(response.sales)) {
                    throw new Error("The sales response has an invalid format.");
                }
                setSales(response.sales);
            })
            .catch((err: unknown) => {
                if (controller.signal.aborted) return;
                setError(
                    err instanceof Error ? err.message : "Unable to load sales.",
                );
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });

        return () => controller.abort();
    }, [refreshKey]);

    const startEditing = (sale: Sale) => {
        setEditingSale(sale);
        setEditForm({
            customerName: sale.customerName,
            contactNumber: sale.contactNumber,
            status: sale.status,
            notes: sale.notes ?? "",
        });
        setError("");
    };

    const refreshSales = () => {
        setLoading(true);
        setError("");
        setRefreshKey((key) => key + 1);
    };

    const saveSale = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!editingSale || !editForm) return;

        setSaving(true);
        setError("");
        try {
            await apiRequest<void>(
                `/orders/${encodeURIComponent(editingSale.orderId)}`,
                {
                    method: "PATCH",
                    body: JSON.stringify(editForm),
                },
            );
            setSales((current) =>
                current.map((sale) =>
                    sale.orderId === editingSale.orderId
                        ? { ...sale, ...editForm }
                        : sale,
                ),
            );
            setEditingSale(null);
            setEditForm(null);
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Unable to update this sale.",
            );
        } finally {
            setSaving(false);
        }
    };

    return (
        <main className="sales-page">
            <header className="sales-header">
                <div>
                    <span className="sales-eyebrow">STORE WORKSPACE / SALES</span>
                    <h1>Sales</h1>
                    <p>Review orders, view pair prescriptions, and edit sale details.</p>
                </div>
                <div className="sales-header-actions">
                    <button className="sales-secondary-button" onClick={() => navigate("/dashboard")}>
                        <ArrowLeft size={16} /> Dashboard
                    </button>
                    <button className="sales-primary-button" onClick={refreshSales} disabled={loading}>
                        Refresh sales
                    </button>
                </div>
            </header>

            {error && (
                <div className="sales-notice sales-notice-error" role="alert">
                    <span>{error}</span>
                    <button aria-label="Dismiss error" onClick={() => setError("")}>
                        <X size={16} />
                    </button>
                </div>
            )}

            <section className="sales-panel">
                <div className="sales-panel-heading">
                    <div>
                        <h2>All sales</h2>
                        <p>{loading ? "Loading sales…" : `${sales.length} sales`}</p>
                    </div>
                    <CircleDollarSign size={21} />
                </div>

                <div className="sales-table-scroll">
                    <table className="sales-table">
                        <thead>
                            <tr>
                                <th>Order</th>
                                <th>Date</th>
                                <th>Customer</th>
                                <th>Order pairs</th>
                                <th>Total</th>
                                <th>Status</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {!loading && sales.length === 0 && (
                                <tr>
                                    <td className="sales-empty" colSpan={7}>
                                        No sales found.
                                    </td>
                                </tr>
                            )}
                            {sales.map((sale) => (
                                <tr key={sale.orderId}>
                                    <td className="sales-order-id">{sale.orderId}</td>
                                    <td>{formatDate(sale.createdAt)}</td>
                                    <td>
                                        <strong>{sale.customerName}</strong>
                                        <span className="sales-subtext">{sale.contactNumber}</span>
                                    </td>
                                    <td>
                                        <div className="sales-pairs">
                                            {sale.pairs.map((pair) => (
                                                <div className="sales-pair" key={pair.id}>
                                                    <span>
                                                        {pair.personName}
                                                        {pair.frame || pair.lens
                                                            ? ` · ${[pair.frame, pair.lens].filter(Boolean).join(" / ")}`
                                                            : ""}
                                                    </span>
                                                    <button
                                                        className="sales-prescription-button"
                                                        disabled={!pair.prescription}
                                                        onClick={() => {
                                                            if (pair.prescription) {
                                                                setPrescription({
                                                                    personName: pair.personName,
                                                                    value: pair.prescription,
                                                                });
                                                            }
                                                        }}
                                                    >
                                                        <FileText size={14} />
                                                        {pair.prescription
                                                            ? "View prescription"
                                                            : "No prescription"}
                                                    </button>
                                                </div>
                                            ))}
                                            {sale.pairs.length === 0 && (
                                                <span className="sales-subtext">No pairs</span>
                                            )}
                                        </div>
                                    </td>
                                    <td>{currency.format(sale.total)}</td>
                                    <td>
                                        <span className="sales-status">
                                            {sale.status.replaceAll("_", " ")}
                                        </span>
                                    </td>
                                    <td>
                                        <button
                                            className="sales-edit-button"
                                            onClick={() => startEditing(sale)}
                                        >
                                            <Edit2 size={14} /> Edit
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>

            {prescription && (
                <div
                    className="sales-modal-backdrop"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) setPrescription(null);
                    }}
                >
                    <section
                        className="sales-modal sales-prescription-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="prescription-title"
                    >
                        <div className="sales-modal-heading">
                            <div>
                                <span className="sales-eyebrow">ORDER PAIR PRESCRIPTION</span>
                                <h2 id="prescription-title">{prescription.personName}</h2>
                            </div>
                            <button
                                className="sales-modal-close"
                                aria-label="Close prescription"
                                onClick={() => setPrescription(null)}
                            >
                                <X size={19} />
                            </button>
                        </div>
                        <p className="sales-prescription-meta">
                            {prescription.value.prescriptionType.replaceAll("_", " ")}
                            {" · "}
                            {formatDate(prescription.value.testingTime)}
                        </p>
                        <div className="prescription-values">
                            <div><strong>Measurement</strong><strong>Right</strong><strong>Left</strong></div>
                            <div><span>Sphere</span><span>{displayValue(prescription.value.rightSphere)}</span><span>{displayValue(prescription.value.leftSphere)}</span></div>
                            <div><span>Cylinder</span><span>{displayValue(prescription.value.rightCylinder)}</span><span>{displayValue(prescription.value.leftCylinder)}</span></div>
                            <div><span>Axis</span><span>{displayValue(prescription.value.rightAxis)}</span><span>{displayValue(prescription.value.leftAxis)}</span></div>
                            <div><span>Add</span><span>{displayValue(prescription.value.rightAdd)}</span><span>{displayValue(prescription.value.leftAdd)}</span></div>
                            <div><span>Pupillary distance</span><span>{displayValue(prescription.value.pupillaryDistance)}</span><span>—</span></div>
                        </div>
                        {prescription.value.notes && (
                            <p className="sales-prescription-notes">
                                <strong>Notes:</strong> {prescription.value.notes}
                            </p>
                        )}
                    </section>
                </div>
            )}

            {editingSale && editForm && (
                <div className="sales-modal-backdrop">
                    <form className="sales-modal" onSubmit={saveSale}>
                        <div className="sales-modal-heading">
                            <div>
                                <span className="sales-eyebrow">EDIT SALE</span>
                                <h2>Order {editingSale.orderId}</h2>
                            </div>
                            <button
                                type="button"
                                className="sales-modal-close"
                                aria-label="Close edit sale"
                                onClick={() => {
                                    setEditingSale(null);
                                    setEditForm(null);
                                }}
                            >
                                <X size={19} />
                            </button>
                        </div>
                        <label className="sales-edit-field">
                            Customer name
                            <input
                                required
                                value={editForm.customerName}
                                onChange={(event) =>
                                    setEditForm({ ...editForm, customerName: event.target.value })
                                }
                            />
                        </label>
                        <label className="sales-edit-field">
                            Contact number
                            <input
                                value={editForm.contactNumber}
                                onChange={(event) =>
                                    setEditForm({ ...editForm, contactNumber: event.target.value })
                                }
                            />
                        </label>
                        <label className="sales-edit-field">
                            Status
                            <select
                                value={editForm.status}
                                onChange={(event) =>
                                    setEditForm({ ...editForm, status: event.target.value })
                                }
                            >
                                <option value="MAKING_IN_PROGRESS">Making in progress</option>
                                <option value="READY_FOR_PICKUP">Ready for pickup</option>
                                <option value="DELIVERED">Delivered</option>
                            </select>
                        </label>
                        <label className="sales-edit-field">
                            Notes
                            <textarea
                                rows={3}
                                value={editForm.notes}
                                onChange={(event) =>
                                    setEditForm({ ...editForm, notes: event.target.value })
                                }
                            />
                        </label>
                        <div className="sales-modal-actions">
                            <button
                                type="button"
                                className="sales-secondary-button"
                                onClick={() => {
                                    setEditingSale(null);
                                    setEditForm(null);
                                }}
                            >
                                Cancel
                            </button>
                            <button className="sales-primary-button" disabled={saving}>
                                <Save size={15} /> {saving ? "Saving…" : "Save changes"}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </main>
    );
}
