
import { Routes, Route, Navigate, Outlet } from "react-router-dom";
import { useAuth, AuthProvider } from "./AuthContext";
import LoginPage from "./pages/LoginPage";
import DashboardPage from "./pages/DashboardPage";
import EyePrescriptionPage from "./pages/EyePrescriptionPage";
import NewCustomerPage from "./pages/NewCustomerPage";
import OrderPage from "./pages/OrderPage";
import SettingsPage from "./pages/SettingsPage";
import SalesPage from "./pages/SalesPage";
import InventoryPage from "./pages/InventoryPage";
import InventoryHomePage from "./pages/InventoryHomePage";
import ProductSalesHomePage from "./pages/ProductSalesHomePage";
import ProductSalesPage from "./pages/ProductSalesPage";
import ShopAnalyticsPage from "./pages/ShopAnalyticsPage";
import OrderManagementPage from "./pages/OrderManagementPage";
import { ThemeProvider } from "./ThemeContext";
import "./theme.css";

function RequireSession() {
    const { user } = useAuth();
    return user ? <Outlet /> : <Navigate to="/" replace />;
}

function RequireAdmin() {
    const { user } = useAuth();
    return user?.role === "ROLE_ADMIN"
        ? <Outlet />
        : <Navigate to="/dashboard" replace />;
}

function App() {
    return (
        <ThemeProvider>
            <AuthProvider>
                <Routes>
                    <Route path="/" element={<LoginPage />} />

                    <Route element={<RequireSession />}>
                        <Route path="/dashboard" element={<DashboardPage />} />

                        <Route path="/new-customer" element={<NewCustomerPage />} />

                        <Route path="/eye-prescription" element={<EyePrescriptionPage />} />

                        <Route path="/orders/new" element={<OrderPage />} />

                        <Route path="/orders/manage" element={<OrderManagementPage />} />

                        <Route path="/orders" element={<OrderPage />} />

                        <Route path="/sales" element={<SalesPage />} />

                        <Route element={<RequireAdmin />}>
                            <Route path="/analytics" element={<ShopAnalyticsPage />} />
                            <Route path="/product-sales" element={<ProductSalesHomePage />} />

                            <Route
                                path="/product-sales/frames"
                                element={<ProductSalesPage category="frames" />}
                            />

                            <Route
                                path="/product-sales/lenses"
                                element={<ProductSalesPage category="lenses" />}
                            />

                            <Route
                                path="/product-sales/spec-boxes"
                                element={<ProductSalesPage category="spec-boxes" />}
                            />

                            <Route
                                path="/product-sales/contact-lenses"
                                element={<ProductSalesPage category="contact-lenses" />}
                            />

                            <Route
                                path="/product-sales/lens-cleaning-sprays"
                                element={<ProductSalesPage category="lens-cleaning-sprays" />}
                            />
                        </Route>

                        <Route path="/inventory" element={<InventoryHomePage />} />

                        <Route
                            path="/inventory/frames"
                            element={<InventoryPage category="frames" />}
                        />

                        <Route
                            path="/inventory/lenses"
                            element={<InventoryPage category="lenses" />}
                        />

                        <Route
                            path="/inventory/spec-boxes"
                            element={<InventoryPage category="spec-boxes" />}
                        />

                        <Route
                            path="/inventory/contact-lenses"
                            element={<InventoryPage category="contact-lenses" />}
                        />

                        <Route
                            path="/inventory/lens-cleaning-sprays"
                            element={<InventoryPage category="lens-cleaning-sprays" />}
                        />

                        <Route path="/settings" element={<SettingsPage />} />
                    </Route>

                    <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
            </AuthProvider>
        </ThemeProvider>
    );
}

export default App;
