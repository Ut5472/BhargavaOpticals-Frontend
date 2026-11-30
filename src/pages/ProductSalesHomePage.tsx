import { ArrowLeft, ChevronRight, CircleDollarSign } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import type { InventoryCategoryKey } from "./InventoryPage";
import "./InventoryPage.css";

const salesCategories: Array<{
    key: InventoryCategoryKey;
    title: string;
}> = [
    { key: "frames", title: "Frames sold" },
    { key: "lenses", title: "Lenses sold" },
    { key: "spec-boxes", title: "Spec boxes sold" },
    { key: "contact-lenses", title: "Contact lenses sold" },
    { key: "lens-cleaning-sprays", title: "Lens cleaning sprays sold" },
];

export default function ProductSalesHomePage() {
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
                    <span className="inventory-eyebrow">STORE REPORTS</span>
                    <h1><CircleDollarSign size={28} /> Product-wise Sales</h1>
                    <p>Select a product category to view its sales report.</p>
                </header>

                <section className="inventory-category-grid" aria-label="Sales categories">
                    {salesCategories.map((category) => (
                        <Link
                            key={category.key}
                            to={`/product-sales/${category.key}`}
                            className="inventory-category-card"
                        >
                            <span className="inventory-category-icon inventory-sales-category-icon">
                                <CircleDollarSign size={22} />
                            </span>
                            <span className="inventory-category-copy">
                                <strong>{category.title}</strong>
                                <small>View quantities sold and sales revenue by product.</small>
                            </span>
                            <ChevronRight className="inventory-category-arrow" size={19} />
                        </Link>
                    ))}
                </section>
            </div>
        </main>
    );
}
