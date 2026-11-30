
import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
    ArrowLeft,
    CheckCircle2,
    UserPlus,
    ClipboardList,
    Pencil,
    ShoppingCart,
    Save,
    Search,
    Trash2,
    Users,
} from "lucide-react";
import {
    getCountries,
    getCountryCallingCode,
    isValidPhoneNumber,
    type CountryCode,
} from "libphonenumber-js";
import { apiRequest } from "../services/api";
import "./NewCustomerPage.css";

type CustomerRequest = {
    customerName: string;
    contactNumber: string;
    customerEmail: string;
    address: string;
};

type CustomerDetails = {
    customerId: string;
    customerEmail: string | null;
    customerName: string;
    contactNumber: string;
    address: string | null;
    createdBy: string;
    createdAt: string;
};

type CustomerResponse = {
    status: "Success" | "Already Exist";
    customerId: string;
    customerName: string;
    contactNumber: string;
    email: string | null;
    address: string | null;
    createdBy: string;
    createdAt: string;
};

type ManagedCustomer = {
    customerId: number;
    customerName: string;
    createdBy: string | null;
    prescriptions?: Array<{ prescriptionId: number }>;
};

type CustomerLookupResponse = {
    contactNumber: string;
    customers: ManagedCustomer[];
};

const countries = getCountries();

function CustomerManagementPanel() {
    const [country, setCountry] = useState<CountryCode>("IN");
    const [phone, setPhone] = useState("");
    const [customers, setCustomers] = useState<ManagedCustomer[]>([]);
    const [loading, setLoading] = useState(false);
    const [savingCustomerId, setSavingCustomerId] = useState<number | null>(null);
    const [editingCustomerId, setEditingCustomerId] = useState<number | null>(null);
    const [editedContactNumber, setEditedContactNumber] = useState("");
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

    const callingCode = `+${getCountryCallingCode(country)}`;
    const combinedPhone = `${callingCode} ${phone.trim()}`;

    const findCustomers = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError("");
        setMessage("");
        setCustomers([]);

        if (!isValidPhoneNumber(combinedPhone)) {
            setError("Enter a valid contact number to find customers.");
            return;
        }

        setLoading(true);
        try {
            const response = await apiRequest<CustomerLookupResponse>(
                "/prescription/customer-history",
                {
                    method: "POST",
                    body: JSON.stringify({ contactNumber: combinedPhone }),
                },
            );
            if (!response || !Array.isArray(response.customers)) {
                throw new Error("The customer lookup response has an invalid format.");
            }
            setCustomers(response.customers);
            if (response.customers.length === 0) {
                setMessage("No customers found for that contact number.");
            }
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to find customers.",
            );
        } finally {
            setLoading(false);
        }
    };

    const saveContactNumber = async (customer: ManagedCustomer) => {
        const nextContactNumber = editedContactNumber.trim();
        setError("");
        setMessage("");

        if (!isValidPhoneNumber(nextContactNumber)) {
            setError("Enter a valid international contact number.");
            return;
        }

        setSavingCustomerId(customer.customerId);
        try {
            await apiRequest<void>(`/customer/${customer.customerId}`, {
                method: "PATCH",
                body: JSON.stringify({ contactNumber: nextContactNumber }),
            });
            setCustomers((current) =>
                current.filter((entry) => entry.customerId !== customer.customerId),
            );
            setEditingCustomerId(null);
            setEditedContactNumber("");
            setMessage(
                `${customer.customerName}'s contact number was updated. Find them again using the new number.`,
            );
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to update the contact number.",
            );
        } finally {
            setSavingCustomerId(null);
        }
    };

    const deleteCustomer = async (customer: ManagedCustomer) => {
        if (
            !window.confirm(
                `Delete ${customer.customerName}? This action cannot be undone.`,
            )
        ) {
            return;
        }

        setError("");
        setMessage("");
        setSavingCustomerId(customer.customerId);
        try {
            await apiRequest<void>(`/customer/${customer.customerId}`, {
                method: "DELETE",
            });
            setCustomers((current) =>
                current.filter((entry) => entry.customerId !== customer.customerId),
            );
            setMessage(`${customer.customerName} was deleted.`);
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Unable to delete customer.",
            );
        } finally {
            setSavingCustomerId(null);
        }
    };

    return (
        <section className="nc-form nc-manage-panel">
            <div className="nc-form-title">
                <h2>Manage Existing Customers</h2>
                <p>Find customers by their current contact number.</p>
            </div>

            <form className="nc-manage-search" onSubmit={findCustomers}>
                <div className="nc-field">
                    <label htmlFor="manage-customer-phone">Contact Number</label>
                    <div className="nc-phone-input">
                        <select
                            aria-label="Country code for customer lookup"
                            value={country}
                            onChange={(event) => {
                                setCountry(event.target.value as CountryCode);
                                setPhone("");
                                setCustomers([]);
                                setError("");
                                setMessage("");
                            }}
                        >
                            {countries.map((countryCode) => (
                                <option key={countryCode} value={countryCode}>
                                    {countryCode} (+{getCountryCallingCode(countryCode)})
                                </option>
                            ))}
                        </select>
                        <input
                            id="manage-customer-phone"
                            type="tel"
                            inputMode="numeric"
                            value={phone}
                            onChange={(event) => {
                                setPhone(event.target.value.replace(/\D/g, "").slice(0, 15));
                                setCustomers([]);
                                setError("");
                                setMessage("");
                            }}
                            placeholder="Enter contact number"
                        />
                    </div>
                </div>
                <button className="nc-primary-button" type="submit" disabled={loading}>
                    <Search size={17} />
                    {loading ? "Searching..." : "Find Customers"}
                </button>
            </form>

            {error && <div className="nc-error" role="alert">{error}</div>}
            {message && <p className="nc-manage-message" role="status">{message}</p>}

            {customers.length > 0 && (
                <div className="nc-managed-customer-list">
                    {customers.map((customer) => (
                        <article className="nc-managed-customer" key={customer.customerId}>
                            <div className="nc-managed-customer-details">
                                <strong>{customer.customerName}</strong>
                                <span>
                                    Customer #{customer.customerId}
                                    {" · "}
                                    {customer.prescriptions?.length ?? 0} prescription(s)
                                </span>
                                {customer.createdBy && (
                                    <small>Created by {customer.createdBy}</small>
                                )}
                            </div>
                            {editingCustomerId === customer.customerId ? (
                                <div className="nc-contact-edit">
                                    <input
                                        aria-label={`New contact number for ${customer.customerName}`}
                                        type="tel"
                                        value={editedContactNumber}
                                        onChange={(event) =>
                                            setEditedContactNumber(event.target.value)
                                        }
                                        placeholder="+91 9876543210"
                                    />
                                    <button
                                        type="button"
                                        className="nc-primary-button"
                                        onClick={() => void saveContactNumber(customer)}
                                        disabled={savingCustomerId === customer.customerId}
                                    >
                                        {savingCustomerId === customer.customerId
                                            ? "Saving..."
                                            : "Save"}
                                    </button>
                                    <button
                                        type="button"
                                        className="nc-cancel-button"
                                        onClick={() => setEditingCustomerId(null)}
                                    >
                                        Cancel
                                    </button>
                                </div>
                            ) : (
                                <div className="nc-managed-actions">
                                    <button
                                        type="button"
                                        className="nc-secondary-action"
                                        onClick={() => {
                                            setEditingCustomerId(customer.customerId);
                                            setEditedContactNumber(combinedPhone);
                                            setError("");
                                            setMessage("");
                                        }}
                                        disabled={savingCustomerId !== null}
                                    >
                                        <Pencil size={15} /> Edit contact
                                    </button>
                                    <button
                                        type="button"
                                        className="nc-delete-action"
                                        onClick={() => void deleteCustomer(customer)}
                                        disabled={savingCustomerId !== null}
                                    >
                                        <Trash2 size={15} /> Delete
                                    </button>
                                </div>
                            )}
                        </article>
                    ))}
                </div>
            )}
        </section>
    );
}

function NewCustomerPage() {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const [pageMode, setPageMode] = useState<"create" | "manage">(() =>
        searchParams.get("mode") === "manage" ? "manage" : "create",
    );

    const [customerName, setCustomerName] = useState("");
    const [customerEmail, setCustomerEmail] = useState("");
    const [address, setAddress] = useState("");

    const [selectedCountry, setSelectedCountry] =
        useState<CountryCode>("IN");

    const [contactNumber, setContactNumber] = useState("");

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [createdCustomer, setCreatedCustomer] =
        useState<CustomerDetails | null>(null);

    const changePageMode = (mode: "create" | "manage") => {
        setPageMode(mode);
        setSearchParams(mode === "manage" ? { mode } : {}, { replace: true });
    };

    const callingCode =
        `+${getCountryCallingCode(selectedCountry)}`;

    const combinedContactNumber =
        `${callingCode} ${contactNumber}`;

    const handleContactChange = (value: string) => {
        setContactNumber(value.replace(/\D/g, "").slice(0, 15));
    };

    const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError("");

        if (!customerName.trim()) {
            setError("Please enter the customer name.");
            return;
        }

        if (!contactNumber.trim()) {
            setError("Please enter the contact number.");
            return;
        }

        if (!isValidPhoneNumber(combinedContactNumber)) {
            setError("Please enter a valid contact number.");
            return;
        }

        const payload: CustomerRequest = {
            customerName: customerName.trim(),
            contactNumber: combinedContactNumber,
            customerEmail: customerEmail.trim(),
            address: address.trim(),
        };


        try {
            setLoading(true);

            const result = await apiRequest<CustomerResponse>(
                "/customer/create",
                {
                    method: "POST",
                    body: JSON.stringify(payload),
                }
            );

            if (result.status === "Already Exist") {
                setError("");

    navigate(
        `/eye-prescription?customerId=${result.customerId}`,
        {
            state: {
                customerId: Number(result.customerId),
                customerName: result.customerName,
                contactNumber: result.contactNumber,
            },
        }
    );

    return;
            }

            if (result.status === "Success") {
                setCreatedCustomer({
                    customerId: result.customerId,
                    customerName: result.customerName,
                    contactNumber: result.contactNumber,
                    customerEmail: result.email,
                    address: result.address,
                    createdBy: result.createdBy,
                    createdAt: result.createdAt,
                });

                setError("");
            } else {
                setError("Unexpected response received from server.");
            }

        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to register customer. Please try again."
            );
        } finally {
            setLoading(false);
        }

    };

    const handleCreatePrescription = () => {
        if (!createdCustomer) return;

        navigate(
            `/eye-prescription?customerId=${createdCustomer.customerId}`,
            {
                state: {
                    customerId: createdCustomer.customerId,
                    customerName: createdCustomer.customerName,
                    contactNumber: createdCustomer.contactNumber,
                },
            }
        );
    };

    const handleReset = () => {
        setCustomerName("");
        setCustomerEmail("");
        setAddress("");
        setContactNumber("");
        setCreatedCustomer(null);
        setError("");
    };

    return (
        <div className="new-customer-page">
        <div className="new-customer-container">

        <button
            type="button"
    className="nc-back-button"
    onClick={() => navigate("/dashboard")}
>
    <ArrowLeft size={18} />
    Back to Dashboard
    </button>

    <div className="nc-heading">
    <div className="nc-heading-icon">
    <UserPlus size={25} />
    </div>

    <div>
    <h1>{pageMode === "create" ? "New Customer" : "Manage Customers"}</h1>
    <p>
        {pageMode === "create"
            ? "Register or manage customers at Bhargava Opticals"
            : "Find existing customers to update or remove their records"}
    </p>
    </div>
    </div>

    <div className="nc-mode-tabs" role="group" aria-label="Customer actions">
        <button
            type="button"
            className={pageMode === "create" ? "selected" : ""}
            aria-pressed={pageMode === "create"}
            onClick={() => changePageMode("create")}
        >
            <UserPlus size={16} /> New Customer
        </button>
        <button
            type="button"
            className={pageMode === "manage" ? "selected" : ""}
            aria-pressed={pageMode === "manage"}
            onClick={() => changePageMode("manage")}
        >
            <Users size={16} /> Manage Existing
        </button>
    </div>

    {pageMode === "manage" ? (
        <CustomerManagementPanel />
    ) : createdCustomer ? (
        <div className="nc-success-card">
        <div className="nc-success-icon">
        <CheckCircle2 size={38} />
        </div>

        <h2>Customer Registered Successfully</h2>
    <p>{createdCustomer.customerName} has been added.</p>

    <div className="nc-customer-summary">
        <div>
            <span>Customer ID</span>
    <strong>{createdCustomer.customerId}</strong>
    </div>

    <div>
    <span>Customer Name</span>
    <strong>{createdCustomer.customerName}</strong>
    </div>

    <div>
    <span>Contact Number</span>
    <strong>{createdCustomer.contactNumber}</strong>
    </div>

    <div>
    <span>Email</span>
    <strong>{createdCustomer.customerEmail || "—"}</strong>
    </div>

    <div>
    <span>Address</span>
    <strong>{createdCustomer.address || "—"}</strong>
    </div>
    </div>

    <div className="nc-actions">
    <button
        type="button"
        className="nc-primary-button"
        onClick={handleCreatePrescription}
        >
        <ClipboardList size={18} />
        Create Prescription
    </button>

    <button
        type="button"
        className="nc-secondary-button"
        disabled
        title="Order creation will be available later"
        >
        <ShoppingCart size={18} />
        Place Order
    </button>
    </div>

    <button
        type="button"
        className="nc-add-another"
        onClick={handleReset}
        >
        <UserPlus size={16} />
        Register Another Customer
    </button>
    </div>
    ) : (
        <form className="nc-form" onSubmit={handleSubmit}>
    <div className="nc-form-title">
        <h2>Customer Information</h2>
    <p>Fields marked with * are mandatory.</p>
    </div>

    <div className="nc-field">
    <label htmlFor="customerName">
        Customer Name <span>*</span>
    </label>

    <input
        id="customerName"
        type="text"
        placeholder="Enter customer name"
        value={customerName}
        maxLength={120}
        onChange={(e) =>
        setCustomerName(e.target.value)
    }
        required
        />
        </div>

        <div className="nc-field">
    <label htmlFor="contactNumber">
        Contact Number <span>*</span>
    </label>

    <div className="nc-phone-input">
    <select
        aria-label="Country"
        value={selectedCountry}
        onChange={(e) => {
        setSelectedCountry(
            e.target.value as CountryCode
        );
        setContactNumber("");
    }}
    >
        {countries.map((country) => (
            <option
                key={country}
            value={country}
                >
                {country} (+
                    {getCountryCallingCode(country)})
                </option>
        ))}
        </select>

        <input
        id="contactNumber"
        type="tel"
        placeholder="Enter phone number"
        value={contactNumber}
        onChange={(e) =>
        handleContactChange(e.target.value)
    }
        required
        />
        </div>

        <small>
        Family members can share the same contact number.
    </small>
    </div>

    <div className="nc-field">
    <label htmlFor="customerEmail">
        Email Address
    </label>

    <input
        id="customerEmail"
        type="email"
        placeholder="Enter email address (optional)"
        value={customerEmail}
        maxLength={255}
        onChange={(e) =>
        setCustomerEmail(e.target.value)
    }
        />
        </div>

        <div className="nc-field">
    <label htmlFor="address">Address</label>

        <textarea
        id="address"
        placeholder="Enter customer address (optional)"
        value={address}
        onChange={(e) => setAddress(e.target.value)}
        rows={3}
        />
        </div>

        {error && (
            <div className="nc-error">
                {error}
                </div>
        )}

        <div className="nc-form-footer">
        <button
            type="button"
        className="nc-cancel-button"
        onClick={() => navigate("/dashboard")}
    >
        Cancel
        </button>

        <button
        type="submit"
        className="nc-primary-button"
        disabled={loading}
        >
        <Save size={18} />
        {loading ? "Registering..." : "Register Customer"}
        </button>
        </div>
        </form>
    )}
    </div>
    </div>
);
}

export default NewCustomerPage;
