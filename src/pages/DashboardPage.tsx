
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../AuthContext";
import { apiRequest } from "../services/api";
import type { LucideIcon } from "lucide-react";
import {
    Activity,
    BadgeCheck,
    BarChart3,
    Bell,
    CalendarDays,
    ChevronRight,
    CircleDollarSign,
    Clock3,
    FileText,
    Glasses,
    LayoutDashboard,
    LogOut,
    Menu,
    Package,
    Plus,
    Settings,
    ShoppingBag,
    Users,
    X,
}from "lucide-react";
import { logout } from "../services/authApi";
import "./DashboardPage.css";

const navigation: Array<{
    label: string;
    icon: LucideIcon;
    path?: string;
    adminOnly?: boolean;
}> = [
    { label: "Dashboard", icon: LayoutDashboard, path: "/dashboard" },
    { label: "Customers", icon: Users, path: "/new-customer?mode=manage" },
    { label: "Eye Testing", icon: Activity, path: "/eye-prescription" },
    { label: "Prescriptions", icon: FileText },
    { label: "Orders & Sales", icon: ShoppingBag, path: "/orders" },
    { label: "View Sales", icon: CircleDollarSign, path: "/sales" },
    { label: "Shop Data Analytics", icon: BarChart3, path: "/analytics", adminOnly: true },
    { label: "Inventory", icon: Package, path: "/inventory" },
    { label: "Invoices", icon: CircleDollarSign },
];

const stats = [
    {
        label: "Total Customers",
        value: "—",
        note: "Connect customer API",
        icon: Users,
        color: "blue",
    },
    {
        label: "Today's Sales",
        value: "—",
        note: "Connect sales API",
        icon: CircleDollarSign,
        color: "green",
    },
    {
        label: "Pending Deliveries",
        value: "—",
        note: "Connect orders API",
        icon: Package,
        color: "orange",
    },
    {
        label: "Pending Payments",
        value: "—",
        note: "Connect payments API",
        icon: Clock3,
        color: "purple",
    },
];

const activities = [
    {
        title: "Customer management",
        description: "Register customers and find their visit history.",
        path: "/new-customer?mode=manage",
        action: "Manage",
        icon: Users,
    },
    {
        title: "Eye testing & prescriptions",
        description: "Save prescription details and measurements.",
        path: "/eye-prescription",
        action: "Open",
        icon: Activity,
    },
    {
        title: "Orders & deliveries",
        description: "Track frame and lens orders through delivery.",
        path: "/orders/manage",
        action: "Manage",
        icon: ShoppingBag,
    },
];

export default function DashboardPage() {
    const navigate = useNavigate();
    const location = useLocation();
    const { user, clearSession } = useAuth();
    const [error, setError] = useState("");
    const [customerCount, setCustomerCount] = useState<number | null>(null);
    const [customerCountError, setCustomerCountError] = useState(false);
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [loggingOut, setLoggingOut] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        apiRequest<{ totalCustomers: number }>("/customer/count", {
            signal: controller.signal,
        })
            .then((response) => {
                if (
                    !response ||
                    !Number.isSafeInteger(response.totalCustomers) ||
                    response.totalCustomers < 0
                ) {
                    throw new Error("The customer count response has an invalid format.");
                }
                setCustomerCount(response.totalCustomers);
            })
            .catch(() => {
                if (!controller.signal.aborted) setCustomerCountError(true);
            });
        return () => controller.abort();
    }, []);

    async function handleLogout() {
        setLoggingOut(true);

        try {
            await logout();
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Unable to log out.",
            );
        } finally {
            clearSession();
            navigate("/", { replace: true });
            setLoggingOut(false);
        }
    }

    const today = new Intl.DateTimeFormat("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
    }).format(new Date());

    return (
        <div className="app-shell">
            {sidebarOpen && (
                <button
                    className="sidebar-overlay"
                    aria-label="Close navigation"
                    onClick={() => setSidebarOpen(false)}
                />
            )}

            <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
                <div className="brand">
                    <div className="brand-icon"><Glasses size={25} /></div>
                    <div>
                        <h2>Bhargava</h2>
                        <span>OPTICALS</span>
                    </div>
                    <button
                        className="mobile-close"
                        aria-label="Close navigation"
                        onClick={() => setSidebarOpen(false)}
                    >
                        <X size={20} />
                    </button>
                </div>

                <div className="nav-heading">WORKSPACE</div>
                <nav className="nav-list">
                    {navigation
                        .filter(({ adminOnly }) => !adminOnly || user?.role === "ROLE_ADMIN")
                        .map(({ label, icon: Icon, path }) => (
                            <button
                                key={label}
                                className={`nav-item ${path?.split("?")[0] === location.pathname ? "active" : ""}`}
                                onClick={() => {
                                    if (path) {
                                        navigate(path);
                                        setSidebarOpen(false);
                                        return;
                                    }
                                    setError(`${label} page will be added in a future step.`);
                                    setSidebarOpen(false);
                                }}
                            >
                                <Icon size={19} />
                                <span>{label}</span>
                                {path?.split("?")[0] === location.pathname && <span className="active-dot" />}
                            </button>
                        ))}
                </nav>

                <div className="sidebar-bottom">
                    <button
                        className="nav-item"
                        onClick={() => {
                            navigate("/settings");
                            setSidebarOpen(false);
                        }}
                    >
                        <Settings size={19} />
                        <span>Settings</span>
                    </button>
                    <div className="sidebar-divider" />
                    <div className="account">
                        <div className="avatar">
                            {(user?.fullName || user?.username || "U")
                                .charAt(0)
                                .toUpperCase()}
                        </div>
                        <div className="account-info">
                            <strong>{user?.fullName ?? "Loading account…"}</strong>
                            <span>{user?.role?.replace("ROLE_", "") ?? " "}</span>
                        </div>
                        <button
                            className="logout-icon"
                            onClick={handleLogout}
                            disabled={loggingOut}
                            aria-label="Log out"
                            title="Log out"
                        >
                            <LogOut size={18} />
                        </button>
                    </div>
                </div>
            </aside>

            <main className="main-area">
                <header className="topbar">
                    <button
                        className="mobile-menu"
                        aria-label="Open navigation"
                        onClick={() => setSidebarOpen(true)}
                    >
                        <Menu size={22} />
                    </button>

                    <div className="breadcrumb">
                        <span>Workspace</span>
                        <ChevronRight size={15} />
                        <strong>Dashboard</strong>
                    </div>

                    <div className="topbar-actions">
                        <div className="today"><CalendarDays size={16} /> {today}</div>
                        <button
                            className="icon-button"
                            aria-label="Notifications"
                            onClick={() => setError("Notifications are not configured yet.")}
                        >
                            <Bell size={19} />
                        </button>
                    </div>
                </header>

                <div className="dashboard-content">
                    <section className="welcome-row">
                        <div>
                            <div className="eyebrow">YOUR STORE AT A GLANCE</div>
                            <h1>Good to see you{user?.fullName ? `, ${user.fullName.split(" ")[0]}` : ""}.</h1>
                            <p>Manage customers, prescriptions, orders and sales from one place.</p>
                        </div>

                        <div className="welcome-actions">
                            <button
                                className="secondary-button"
                                onClick={() => navigate("/sales")}
                            >
                                <CircleDollarSign size={17} /> View Sales
                            </button>
                            <button
                                className="primary-button"
                                onClick={() => navigate("/new-customer")}
                            >
                                <Plus size={18} /> New Customer
                            </button>
                        </div>
                    </section>

                    {error && (
                        <div className="notice notice-error" role="alert">
                            <span>{error}</span>
                            <button onClick={() => setError("")} aria-label="Dismiss">
                                <X size={16} />
                            </button>
                        </div>
                    )}

                    <section className="stats-grid">
                        {stats.map(({ label, value, note, icon: Icon, color }) => {
                            const displayedValue = label === "Total Customers"
                                ? customerCount === null
                                    ? "—"
                                    : customerCount.toLocaleString("en-IN")
                                : value;
                            const displayedNote = label === "Total Customers"
                                ? customerCountError
                                    ? "Unable to load customer count"
                                    : customerCount === null
                                        ? "Loading distinct customers…"
                                        : "Distinct customer records"
                                : note;

                            return (
                            <article className="stat-card" key={label}>
                                <div className="stat-top">
                                    <span>{label}</span>
                                    <div className={`stat-icon ${color}`}><Icon size={20} /></div>
                                </div>
                                <div className="stat-value">{displayedValue}</div>
                                <div className="stat-note">{displayedNote}</div>
                            </article>
                            );
                        })}
                    </section>

                    <section className="dashboard-grid">
                        <article className="panel quick-panel">
                            <div className="panel-heading">
                                <div>
                                    <h2>Quick Actions</h2>
                                    <p>Common tasks for your shop</p>
                                </div>
                            </div>

                            <div className="quick-grid">
                                <button onClick={() => navigate("/new-customer")}>
                                    <span className="quick-icon blue"><Users size={21} /></span>
                                    <strong>Add Customer</strong>
                                    <span>Register a new customer</span>
                                    <ChevronRight size={17} className="quick-arrow" />
                                </button>

                                <button onClick={() => navigate("/eye-prescription")}>
                                    <span className="quick-icon purple"><Activity size={21} /></span>
                                    <strong>Eye Testing</strong>
                                    <span>Record eye measurements</span>
                                    <ChevronRight size={17} className="quick-arrow" />
                                </button>

                                <button onClick={() => navigate("/orders")}>
                                    <span className="quick-icon orange"><ShoppingBag size={21} /></span>
                                    <strong>New Order</strong>
                                    <span>Create a frame or lens order</span>
                                    <ChevronRight size={17} className="quick-arrow" />
                                </button>

                                <button onClick={() => navigate("/orders?view=pickup")}>
                                    <span className="quick-icon green"><BadgeCheck size={21} /></span>
                                    <strong>Customer collect</strong>
                                    <span>Find a delivery slip and complete pickup</span>
                                    <ChevronRight size={17} className="quick-arrow" />
                                </button>

                                <button onClick={() => navigate("/inventory")}>
                                    <span className="quick-icon blue"><Package size={21} /></span>
                                    <strong>Inventory Management</strong>
                                    <span>Manage frames, lenses, and accessories</span>
                                    <ChevronRight size={17} className="quick-arrow" />
                                </button>

                                {user?.role === "ROLE_ADMIN" && (
                                    <button onClick={() => navigate("/product-sales")}>
                                        <span className="quick-icon green"><CircleDollarSign size={21} /></span>
                                        <strong>Product-wise Sales</strong>
                                        <span>View units sold by product category</span>
                                        <ChevronRight size={17} className="quick-arrow" />
                                    </button>
                                )}
                            </div>
                        </article>

                        <article className="panel overview-panel">
                            <div className="panel-heading">
                                <div>
                                    <h2>Business Overview</h2>
                                    <p>Your operational snapshot</p>
                                </div>
                            </div>

                            <div className="overview-empty">
                                <div className="overview-graphic"><Glasses size={32} /></div>
                                <h3>Your store, organized</h3>
                                <p>Sales trends, pending deliveries and payment summaries will appear here once the backend APIs are connected.</p>
                            </div>
                        </article>
                    </section>

                    <section className="panel activity-panel">
                        <div className="panel-heading">
                            <div>
                                <h2>Application Modules</h2>
                                <p>Open common workflows for your store</p>
                            </div>
                            <span className="module-count">3 core workflows</span>
                        </div>

                        <div className="activity-list">
                            {activities.map(({ title, description, path, action, icon: Icon }) => (
                                <button
                                    className="activity-row"
                                    key={title}
                                    type="button"
                                    onClick={() => navigate(path)}
                                >
                                    <div className="activity-icon"><Icon size={20} /></div>
                                    <div className="activity-description">
                                        <strong>{title}</strong>
                                        <span>{description}</span>
                                    </div>
                                    <span className="module-action">{action}</span>
                                </button>
                            ))}
                        </div>
                    </section>

                    <footer className="dashboard-footer">
                        <span>Bhargava Opticals · Store Management</span>
                        <span>Secure workspace</span>
                    </footer>
                </div>
            </main>
        </div>
    );
}
