import { ArrowLeft, ChevronRight, Package } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import {
    inventoryCategories,
    type InventoryCategoryKey,
} from "./InventoryPage";
import "./InventoryPage.css";

function InventoryIllustration({ category }: { category: InventoryCategoryKey }) {
    const sharedProps = {
        "aria-hidden": true as const,
        fill: "none",
        stroke: "currentColor",
        strokeLinecap: "round" as const,
        strokeLinejoin: "round" as const,
        strokeWidth: 2,
        viewBox: "0 0 48 48",
    };

    switch (category) {
        case "frames":
            return (
                <svg {...sharedProps}>
                    <path d="M4 17.5 5.2 13A3 3 0 0 1 8.1 11h7.8a3 3 0 0 1 3 3v7a7 7 0 0 1-7 7h-.8a7 7 0 0 1-7-7v-3.5Z" />
                    <path d="m44 17.5-1.2-4.5a3 3 0 0 0-2.9-2h-7.8a3 3 0 0 0-3 3v7a7 7 0 0 0 7 7h.8a7 7 0 0 0 7-7v-3.5Z" />
                    <path d="M19 16c3-2 7-2 10 0M4 18l-2-1M44 18l2-1" />
                </svg>
            );
        case "lenses":
            return (
                <svg {...sharedProps}>
                    <circle cx="24" cy="24" r="17" />
                    <path d="M14 31c2.2 3.1 5.8 5 10 5M29 10c6 2 10 7.4 11 13" />
                    <path d="m32 14 3 1" />
                </svg>
            );
        case "spec-boxes":
            return (
                <svg {...sharedProps}>
                    <path d="M8 20c0-2.2 1.8-4 4-4h24c2.2 0 4 1.8 4 4v15c0 2.2-1.8 4-4 4H12c-2.2 0-4-1.8-4-4V20Z" />
                    <path d="M8 22h32M15 16v-3a9 9 0 0 1 18 0v3M17 29h14M19 29a4 4 0 0 0 8 0" />
                </svg>
            );
        case "contact-lenses":
            return (
                <svg {...sharedProps}>
                    <circle cx="24" cy="24" r="17" />
                    <path d="M12 17c3.4 5.3 3.4 8.7 0 14M36 17c-3.4 5.3-3.4 8.7 0 14" />
                    <path d="M18 11c3.7 2 8.3 2 12 0" />
                </svg>
            );
        case "lens-cleaning-sprays":
            return (
                <svg {...sharedProps}>
                    <path d="M19 15h13l3 5v19H14V20l5-5Z" />
                    <path d="M20 15V9h11v6M22 9V5h13M33 7h7v3h-5M20 24h11" />
                    <path d="M35 21h5M38 18v6" />
                </svg>
            );
    }
}

export default function InventoryHomePage() {
    const navigate = useNavigate();

    return (
        <main className="inventory-page">
            <div className="inventory-container">
                <button
                    className="inventory-back"
                    type="button"
                    onClick={() => navigate("/dashboard")}
                >
                    <ArrowLeft size={17} />
                    Back to Dashboard
                </button>

                <header className="inventory-heading">
                    <span className="inventory-eyebrow">SHOP OPERATIONS</span>
                    <h1><Package size={28} /> Inventory Management</h1>
                    <p>Select an inventory category to open its dedicated stock page.</p>
                </header>

                <section className="inventory-category-grid" aria-label="Inventory categories">
                    {inventoryCategories.map((category) => (
                        <Link
                            key={category.key}
                            to={`/inventory/${category.key}`}
                            className="inventory-category-card"
                        >
                            <span
                                className={`inventory-category-icon inventory-category-icon-${category.key}`}
                            >
                                <InventoryIllustration category={category.key} />
                            </span>
                            <span className="inventory-category-copy">
                                <strong>{category.title}</strong>
                                <small>{category.description}</small>
                            </span>
                            <ChevronRight className="inventory-category-arrow" size={19} />
                        </Link>
                    ))}
                </section>
            </div>
        </main>
    );
}
