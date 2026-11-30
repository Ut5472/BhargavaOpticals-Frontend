import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
    ArrowLeft,
    Package,
    Pencil,
    Plus,
    Save,
    ScanLine,
    Search,
    Trash2,
    X,
} from "lucide-react";
import { apiRequest } from "../services/api";
import "./InventoryPage.css";

export type InventoryCategoryKey =
    | "frames"
    | "lenses"
    | "spec-boxes"
    | "contact-lenses"
    | "lens-cleaning-sprays";

type InventoryCategory = {
    key: InventoryCategoryKey;
    title: string;
    description: string;
    itemLabel: string;
    typeLabel: string;
    variantLabel: string;
};

type InventoryItem = {
    inventoryId: number;
    barcode: string;
    brand: string;
    itemName: string;
    productType: string;
    variant: string;
    quantity: number;
    unitPrice: number;
};

type InventoryFormData = Omit<InventoryItem, "inventoryId" | "quantity" | "unitPrice"> & {
    quantity: string;
    unitPrice: string;
};

const INVENTORY_PAGE_SIZE = 10;

export const inventoryCategories: InventoryCategory[] = [
    {
        key: "frames",
        title: "Frames in stock",
        description: "Browse frame models, types, and series in stock.",
        itemLabel: "Model number",
        typeLabel: "Frame type",
        variantLabel: "Series",
    },
    {
        key: "lenses",
        title: "Lenses in stock",
        description: "Review lens types, powers, and coatings in stock.",
        itemLabel: "Lens name",
        typeLabel: "Lens type",
        variantLabel: "Power / coating",
    },
    {
        key: "spec-boxes",
        title: "Spec box",
        description: "Manage spectacle cases and storage boxes.",
        itemLabel: "Product name",
        typeLabel: "Box type",
        variantLabel: "Size / details",
    },
    {
        key: "contact-lenses",
        title: "Contact lens",
        description: "Track contact lens brands, types, and powers.",
        itemLabel: "Product name",
        typeLabel: "Lens type",
        variantLabel: "Power",
    },
    {
        key: "lens-cleaning-sprays",
        title: "Lens cleaning spray",
        description: "Manage lens cleaning spray sizes and quantities.",
        itemLabel: "Product name",
        typeLabel: "Volume",
        variantLabel: "Pack details",
    },
];

function createEmptyForm(): InventoryFormData {
    return {
        barcode: "",
        brand: "",
        itemName: "",
        productType: "",
        variant: "",
        quantity: "",
        unitPrice: "",
    };
}

function toFormData(item: InventoryItem): InventoryFormData {
    return {
        barcode: item.barcode,
        brand: item.brand,
        itemName: item.itemName,
        productType: item.productType,
        variant: item.variant,
        quantity: String(item.quantity),
        unitPrice: String(item.unitPrice),
    };
}

type InventoryPageProps = {
    category: InventoryCategoryKey;
};

export default function InventoryPage({ category: categoryKey }: InventoryPageProps) {
    const navigate = useNavigate();
    const barcodeInputRef = useRef<HTMLInputElement>(null);
    const category = inventoryCategories.find((entry) => entry.key === categoryKey)!;

    const [items, setItems] = useState<InventoryItem[]>([]);
    const [currentPage, setCurrentPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [formOpen, setFormOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
    const [formData, setFormData] = useState<InventoryFormData>(createEmptyForm);
    const [barcodeQuery, setBarcodeQuery] = useState("");
    const [barcodeMessage, setBarcodeMessage] = useState("");
    const [highlightedItemId, setHighlightedItemId] = useState<number | null>(null);

    useEffect(() => {
        let isCurrentPage = true;
        setItems([]);
        setLoading(true);
        setError("");
        setBarcodeQuery("");
        setBarcodeMessage("");
        setHighlightedItemId(null);
        setFormOpen(false);
        setCurrentPage(1);

        apiRequest<{ items: InventoryItem[] }>(`/inventory/${categoryKey}`)
            .then((response) => {
                if (!response || !Array.isArray(response.items)) {
                    throw new Error("The inventory response has an invalid format.");
                }
                if (isCurrentPage) setItems(response.items);
            })
            .catch((requestError: unknown) => {
                if (isCurrentPage) {
                    setError(
                        requestError instanceof Error
                            ? requestError.message
                            : "Unable to load inventory.",
                    );
                }
            })
            .finally(() => {
                if (isCurrentPage) setLoading(false);
            });

        return () => {
            isCurrentPage = false;
        };
    }, [categoryKey]);

    const visibleItems = useMemo(() => {
        const query = barcodeQuery.trim().toLocaleLowerCase();
        if (!query) return items;
        return items.filter((item) => item.barcode.toLocaleLowerCase().includes(query));
    }, [barcodeQuery, items]);
    const pageCount = Math.max(1, Math.ceil(visibleItems.length / INVENTORY_PAGE_SIZE));
    const pageItems = visibleItems.slice(
        (currentPage - 1) * INVENTORY_PAGE_SIZE,
        currentPage * INVENTORY_PAGE_SIZE,
    );
    const firstVisibleItem = visibleItems.length === 0
        ? 0
        : (currentPage - 1) * INVENTORY_PAGE_SIZE + 1;
    const lastVisibleItem = Math.min(currentPage * INVENTORY_PAGE_SIZE, visibleItems.length);

    useEffect(() => {
        setCurrentPage((page) => Math.min(page, pageCount));
    }, [pageCount]);

    const openAddForm = () => {
        setEditingItem(null);
        setFormData(createEmptyForm());
        setError("");
        setFormOpen(true);
    };

    const openEditForm = (item: InventoryItem) => {
        setEditingItem(item);
        setFormData(toFormData(item));
        setError("");
        setFormOpen(true);
    };

    const closeForm = () => {
        setFormOpen(false);
        setEditingItem(null);
        setFormData(createEmptyForm());
    };

    const handleFormSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setSaving(true);
        setError("");

        const payload = {
            ...formData,
            barcode: formData.barcode.trim(),
            brand: formData.brand.trim(),
            itemName: formData.itemName.trim(),
            productType: formData.productType.trim(),
            variant: formData.variant.trim(),
            quantity: Number(formData.quantity),
            unitPrice: Number(formData.unitPrice),
        };

        try {
            const result = await apiRequest<InventoryItem>(
                editingItem
                    ? `/inventory/${categoryKey}/${editingItem.inventoryId}`
                    : `/inventory/${categoryKey}`,
                {
                    method: editingItem ? "PUT" : "POST",
                    body: JSON.stringify(payload),
                },
            );
            if (!result || !Number.isInteger(result.inventoryId)) {
                throw new Error("The inventory save response has an invalid format.");
            }

            setItems((current) =>
                editingItem
                    ? current.map((item) =>
                          item.inventoryId === result.inventoryId ? result : item,
                      )
                    : [result, ...current],
            );
            if (!editingItem) setCurrentPage(1);
            closeForm();
        } catch (requestError) {
            setError(
                requestError instanceof Error
                    ? requestError.message
                    : "Unable to save inventory item.",
            );
        } finally {
            setSaving(false);
        }
    };

    const deleteItem = async (item: InventoryItem) => {
        if (!window.confirm(`Delete ${item.itemName} from inventory?`)) return;

        setError("");
        setSaving(true);
        try {
            await apiRequest<void>(
                `/inventory/${categoryKey}/${item.inventoryId}`,
                { method: "DELETE" },
            );
            setItems((current) =>
                current.filter((entry) => entry.inventoryId !== item.inventoryId),
            );
            if (highlightedItemId === item.inventoryId) {
                setHighlightedItemId(null);
                setBarcodeMessage("");
            }
        } catch (requestError) {
            setError(
                requestError instanceof Error
                    ? requestError.message
                    : "Unable to delete inventory item.",
            );
        } finally {
            setSaving(false);
        }
    };

    const searchBarcode = () => {
        const barcode = barcodeQuery.trim();
        setBarcodeMessage("");
        setHighlightedItemId(null);

        if (!barcode) {
            setBarcodeMessage("Scan or enter a barcode first.");
            return;
        }

        const item = items.find(
            (entry) => entry.barcode.toLocaleLowerCase() === barcode.toLocaleLowerCase(),
        );
        if (!item) {
            setBarcodeMessage(`No ${category.title.toLowerCase()} item found for barcode ${barcode}.`);
            return;
        }

        setHighlightedItemId(item.inventoryId);
        setBarcodeMessage(`Found ${item.itemName}.`);
    };

    const handleBarcodeSearch = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        searchBarcode();
    };

    return (
        <main className="inventory-page">
            <div className="inventory-container">
                <button
                    className="inventory-back"
                    type="button"
                    onClick={() => navigate("/inventory")}
                >
                    <ArrowLeft size={17} />
                    Back to Inventory Management
                </button>

                <header className="inventory-heading">
                    <span className="inventory-eyebrow">SHOP OPERATIONS</span>
                    <h1><Package size={28} /> {category.title}</h1>
                    <p>{category.description}</p>
                </header>

                <section className="inventory-panel">
                    <div className="inventory-panel-heading">
                        <div>
                            <h2>Stock items</h2>
                            <p>
                                {error && items.length === 0
                                    ? "Stock data unavailable"
                                    : `${items.length} ${items.length === 1 ? "product" : "products"} · ${items.reduce((total, item) => total + item.quantity, 0)} units in stock`}
                            </p>
                        </div>
                        <button
                            className="inventory-primary-button"
                            type="button"
                            onClick={openAddForm}
                        >
                            <Plus size={17} /> Add Item
                        </button>
                    </div>

                    <form className="inventory-barcode-form" onSubmit={handleBarcodeSearch}>
                        <div className="inventory-barcode-input">
                            <Search size={17} />
                            <input
                                ref={barcodeInputRef}
                                aria-label="Scan or enter barcode"
                                value={barcodeQuery}
                                onChange={(event) => {
                                    setBarcodeQuery(event.target.value);
                                    setBarcodeMessage("");
                                    setHighlightedItemId(null);
                                    setCurrentPage(1);
                                }}
                                onKeyDown={(event) => {
                                    if (event.key === "Enter") {
                                        event.preventDefault();
                                        searchBarcode();
                                    }
                                }}
                                placeholder="Scan or enter a barcode, then press Enter"
                            />
                        </div>
                        <button
                            className="inventory-secondary-button"
                            type="button"
                            onClick={() => {
                                setBarcodeQuery("");
                                setBarcodeMessage("Ready to read barcode. Use a barcode scanner or type the code.");
                                barcodeInputRef.current?.focus();
                            }}
                        >
                            <ScanLine size={17} /> Read Barcode
                        </button>
                    </form>

                    {barcodeMessage && (
                        <p className="inventory-barcode-message" role="status">
                            {barcodeMessage}
                        </p>
                    )}
                    {error && <div className="inventory-error" role="alert">{error}</div>}

                    {loading ? (
                        <div className="inventory-empty">Loading inventory…</div>
                    ) : error && items.length === 0 ? null : visibleItems.length === 0 ? (
                        <div className="inventory-empty">
                            {barcodeQuery
                                ? "No inventory items match this barcode."
                                : "No items are recorded in this inventory yet."}
                        </div>
                    ) : (
                        <div className="inventory-table-wrap">
                            <table className="inventory-table">
                                <thead>
                                    <tr>
                                        <th>Barcode</th>
                                        <th>Brand</th>
                                        <th>{category.itemLabel}</th>
                                        <th>{category.typeLabel}</th>
                                        <th>{category.variantLabel}</th>
                                        <th>Stock</th>
                                        <th>Unit price</th>
                                        <th>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {pageItems.map((item) => (
                                        <tr
                                            key={item.inventoryId}
                                            className={
                                                highlightedItemId === item.inventoryId
                                                    ? "highlighted"
                                                    : ""
                                            }
                                        >
                                            <td>{item.barcode}</td>
                                            <td>{item.brand}</td>
                                            <td><strong>{item.itemName}</strong></td>
                                            <td>{item.productType}</td>
                                            <td>{item.variant || "—"}</td>
                                            <td>{item.quantity}</td>
                                            <td>
                                                {new Intl.NumberFormat("en-IN", {
                                                    style: "currency",
                                                    currency: "INR",
                                                }).format(item.unitPrice)}
                                            </td>
                                            <td>
                                                <div className="inventory-row-actions">
                                                    <button
                                                        type="button"
                                                        aria-label={`Edit ${item.itemName}`}
                                                        title="Edit item"
                                                        disabled={saving}
                                                        onClick={() => openEditForm(item)}
                                                    >
                                                        <Pencil size={15} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        aria-label={`Delete ${item.itemName}`}
                                                        title="Delete item"
                                                        disabled={saving}
                                                        onClick={() => void deleteItem(item)}
                                                    >
                                                        <Trash2 size={15} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                    {!loading && visibleItems.length > 0 && (
                        <div className="inventory-pagination" aria-label="Inventory pagination">
                            <span>
                                Showing {firstVisibleItem}–{lastVisibleItem} of {visibleItems.length} items
                            </span>
                            <div className="inventory-pagination-controls">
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
                    )}
                </section>
            </div>

            {formOpen && (
                <div className="inventory-modal-backdrop" role="presentation">
                    <section
                        className="inventory-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="inventory-form-title"
                    >
                        <div className="inventory-modal-heading">
                            <div>
                                <h2 id="inventory-form-title">
                                    {editingItem ? "Update inventory item" : "Add inventory item"}
                                </h2>
                                <p>{category.title}</p>
                            </div>
                            <button
                                type="button"
                                aria-label="Close form"
                                onClick={closeForm}
                                disabled={saving}
                            >
                                <X size={19} />
                            </button>
                        </div>

                        <form className="inventory-form" onSubmit={handleFormSubmit}>
                            <label>
                                Barcode
                                <input
                                    required
                                    value={formData.barcode}
                                    onChange={(event) =>
                                        setFormData((current) => ({
                                            ...current,
                                            barcode: event.target.value,
                                        }))
                                    }
                                />
                            </label>
                            <label>
                                Brand
                                <input
                                    required
                                    value={formData.brand}
                                    onChange={(event) =>
                                        setFormData((current) => ({
                                            ...current,
                                            brand: event.target.value,
                                        }))
                                    }
                                />
                            </label>
                            <label>
                                {category.itemLabel}
                                <input
                                    required
                                    value={formData.itemName}
                                    onChange={(event) =>
                                        setFormData((current) => ({
                                            ...current,
                                            itemName: event.target.value,
                                        }))
                                    }
                                />
                            </label>
                            <label>
                                {category.typeLabel}
                                <input
                                    required
                                    value={formData.productType}
                                    onChange={(event) =>
                                        setFormData((current) => ({
                                            ...current,
                                            productType: event.target.value,
                                        }))
                                    }
                                />
                            </label>
                            <label>
                                {category.variantLabel}
                                <input
                                    value={formData.variant}
                                    onChange={(event) =>
                                        setFormData((current) => ({
                                            ...current,
                                            variant: event.target.value,
                                        }))
                                    }
                                />
                            </label>
                            <label>
                                Quantity in stock
                                <input
                                    required
                                    type="number"
                                    min="0"
                                    step="1"
                                    value={formData.quantity}
                                    onChange={(event) =>
                                        setFormData((current) => ({
                                            ...current,
                                            quantity: event.target.value,
                                        }))
                                    }
                                />
                            </label>
                            <label>
                                Unit price (INR)
                                <input
                                    required
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={formData.unitPrice}
                                    onChange={(event) =>
                                        setFormData((current) => ({
                                            ...current,
                                            unitPrice: event.target.value,
                                        }))
                                    }
                                />
                            </label>

                            {error && <div className="inventory-error" role="alert">{error}</div>}

                            <div className="inventory-form-actions">
                                <button
                                    type="button"
                                    className="inventory-cancel-button"
                                    onClick={closeForm}
                                    disabled={saving}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="inventory-primary-button"
                                    disabled={saving}
                                >
                                    <Save size={16} />
                                    {saving
                                        ? "Saving..."
                                        : editingItem
                                            ? "Save Changes"
                                            : "Add Item"}
                                </button>
                            </div>
                        </form>
                    </section>
                </div>
            )}
        </main>
    );
}
