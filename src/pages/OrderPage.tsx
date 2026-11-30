import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
    getCountries,
    getCountryCallingCode,
    isValidPhoneNumber,
    parsePhoneNumberFromString,
    type CountryCode,
} from "libphonenumber-js";
import { apiRequest } from "../services/api";
import {
    ArrowLeft,
    BadgeCheck,
    CalendarDays,
    Check,
    CircleDollarSign,
    Clock3,
    CreditCard,
    Eye,
    EyeOff,
    FileText,
    Glasses,
    Plus,
    Printer,
    Receipt,
    Search,
    ShoppingBag,
    Trash2,
    UserRound,
    Users,
    X,
} from "lucide-react";
import "./OrderPage.css";

type OrderStatus = "DRAFT" | "MAKING_IN_PROGRESS" | "READY_FOR_PICKUP" | "DELIVERED";
type PaymentMethod = "CASH" | "UPI" | "CARD" | "BANK_TRANSFER" | "OTHER";

type CustomerPrescription = {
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

type FamilyCustomer = {
    customerId: number;
    customerName: string;
    createdBy: string | null;
    prescriptions: CustomerPrescription[];
};

type CustomerHistoryResponse = {
    contactNumber: string;
    customers: FamilyCustomer[];
};

type CustomerCreateRequest = {
    customerName: string;
    contactNumber: string;
    customerEmail: string;
    address: string;
};

type CustomerCreateResponse = {
    status: "Success" | "Already Exist";
    customerId: string;
    customerName: string;
    contactNumber: string;
};

type FrameSelection = {
    barcode: string;
    brand: string;
    frameType: string;
    colour: string;
    warranty: string;
    modelNumber: string;
    series: string;
    wholesalePrice: number;
    retailPrice: number;
};

type FrameSuggestionField = "brand" | "frameType" | "modelNumber" | "series";
type LensSuggestionField =
    | "brand"
    | "variant"
    | "material"
    | "index"
    | "coating"
    | "type";

type FrameLookupResponse = {
    frame: FrameSelection | null;
};

type LensLookupResponse = {
    lens: LensSelection | null;
};

type PlaceOrderResponse = {
    orderId: string;
    deliverySlipId: string;
};

type CatalogSuggestionResponse = {
    options: string[];
};

type FrameSuggestionTarget = {
    pairId: string;
    field: FrameSuggestionField;
    query: string;
};

type LensSelection = {
    barcode: string;
    index: string;
    material: string;
    coating: string;
    brand: string;
    variant: string;
    type: string;
    tinted: boolean;
    tintDetails: string;
    power: string;
    wholesalePrice: number;
    retailPrice: number;
    charges: number;
    quantity: number;
};

type OrderPair = {
    id: string;
    customerId: number | null;
    prescriptionId: number | null;
    frameEnabled: boolean;
    lensEnabled: boolean;
    frame: FrameSelection;
    lens: LensSelection;
    discount: number;
    isRx: boolean;
    deliveryDate: string;
};

type OrderItem = {
    id: string;
    name: string;
    quantity: number;
    wholesalePrice: number;
    price: number;
};

type Payment = {
    id: string;
    amount: number;
    method: PaymentMethod;
    paidAt: string;
};

type OrderRecord = {
    id: string;
    title: string;
    createdAt: string;
    customerId: number | null;
    customerName: string;
    contactNumber: string;
    contactCountry: CountryCode;
    familyMembers: FamilyCustomer[];
    pairs: OrderPair[];
    items: OrderItem[];
    discount: number;
    taxRate: number;
    requiredAdvance: number;
    payments: Payment[];
    notes: string;
    status: OrderStatus;
    orderId?: string;
    deliverySlipId?: string;
    invoiceId?: string;
    invoiceGeneratedAt?: string;
};

type Workspace = {
    version: 2;
    orders: OrderRecord[];
    tabIds: string[];
    activeTabId: string;
};

type OrderLaunchState = {
    customerId?: number;
    customerName?: string;
    contactNumber?: string;
};

const STORAGE_KEY = "bhargava-opticals.orders.v2";
const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
    { value: "CASH", label: "Cash" },
    { value: "UPI", label: "UPI" },
    { value: "CARD", label: "Card" },
    { value: "BANK_TRANSFER", label: "Bank transfer" },
    { value: "OTHER", label: "Other" },
];

const makeId = () => crypto.randomUUID();
const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
const COUNTRY_CODES = getCountries()
    .map((country) => ({
        country,
        name: regionNames.of(country) || country,
        code: `+${getCountryCallingCode(country)}`,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

function createPair(
    customerId: number | null = null,
    prescriptionId: number | null = null,
): OrderPair {
    return {
        id: makeId(),
        customerId,
        prescriptionId,
        frameEnabled: true,
        lensEnabled: true,
        frame: {
            barcode: "",
            brand: "",
            frameType: "",
            colour: "",
            warranty: "",
            modelNumber: "",
            series: "",
            wholesalePrice: 0,
            retailPrice: 0,
        },
        lens: {
            barcode: "",
            index: "",
            material: "",
            coating: "",
            brand: "",
            variant: "",
            type: "SINGLE_VISION",
            tinted: false,
            tintDetails: "",
            power: "",
            wholesalePrice: 0,
            retailPrice: 0,
            charges: 0,
            quantity: 2,
        },
        discount: 0,
        isRx: false,
        deliveryDate: "",
    };
}

function createDraft(number: number): OrderRecord {
    return {
        id: makeId(),
        title: `Order ${number}`,
        createdAt: new Date().toISOString(),
        customerId: null,
        customerName: "",
        contactNumber: "",
        contactCountry: "IN",
        familyMembers: [],
        pairs: [],
        items: [],
        discount: 0,
        taxRate: 0,
        requiredAdvance: 0,
        payments: [],
        notes: "",
        status: "DRAFT",
    };
}

function createWorkspace(): Workspace {
    const firstDraft = createDraft(1);
    return {
        version: 2,
        orders: [firstDraft],
        tabIds: [firstDraft.id],
        activeTabId: firstDraft.id,
    };
}

type LegacyFamilyMember = { id: string; name: string; relationship?: string };
type LegacyPair = {
    id: string;
    customerId: string;
    prescription?: string;
    frame?: string;
    lens?: string;
    lensCategory?: string;
    contactLensPower?: string;
    framePrice?: number;
    lensPrice?: number;
    quantity?: number;
    discount?: number;
    tint?: string;
    extraCharges?: number;
    isRx?: boolean;
    deliveryDate?: string;
};
type LegacyOrder = Omit<OrderRecord, "customerId" | "contactCountry" | "familyMembers" | "pairs" | "items"> & {
    customerId: string;
    contactNumber: string;
    familyMembers: LegacyFamilyMember[];
    pairs: LegacyPair[];
    items: Array<OrderItem & { customName?: string }>;
};

function migrateLegacyWorkspace(value: unknown): Workspace | null {
    if (!value || typeof value !== "object") return null;
    const legacy = value as {
        version?: number;
        orders?: LegacyOrder[];
        tabIds?: string[];
        activeTabId?: string;
    };
    if (
        legacy.version !== 1 ||
        !Array.isArray(legacy.orders) ||
        !Array.isArray(legacy.tabIds)
    ) {
        return null;
    }

    let syntheticCustomerId = -1;
    const customerIds = new Map<string, number>();
    const toCustomer = (
        legacyId: string,
        name: string,
    ): FamilyCustomer => {
        let customerId = customerIds.get(legacyId);
        if (customerId === undefined) {
            customerId = syntheticCustomerId--;
            customerIds.set(legacyId, customerId);
        }
        return {
            customerId,
            customerName: name || "Customer",
            createdBy: null,
            prescriptions: [],
        };
    };

    const orders: OrderRecord[] = legacy.orders.map((order): OrderRecord => {
        const phone = parsePhoneNumberFromString(order.contactNumber ?? "");
        const contactCountry = phone?.country ?? "IN";
        const contactNumber =
            phone?.nationalNumber ?? (order.contactNumber ?? "").replace(/\D/g, "");
        const mainLegacyId =
            order.customerId && order.customerId !== "primary"
                ? order.customerId
                : `primary:${order.id}`;
        const mainCustomer = toCustomer(mainLegacyId, order.customerName);
        const legacyFamily = Array.isArray(order.familyMembers)
            ? order.familyMembers
            : [];
        const familyByLegacyId = new Map<string, FamilyCustomer>([
            [mainLegacyId, mainCustomer],
        ]);
        for (const member of legacyFamily) {
            familyByLegacyId.set(
                member.id,
                toCustomer(member.id, member.name),
            );
        }
        const familyMembers = [...familyByLegacyId.values()];
        const pairs = (order.pairs ?? []).map((pair) => {
            const customerId =
                familyByLegacyId.get(pair.customerId)?.customerId ??
                mainCustomer.customerId;
            const isContactLens = pair.lensCategory === "Contact lens";
            return {
                id: pair.id || makeId(),
                customerId,
                prescriptionId: null,
                frameEnabled: Boolean(pair.frame),
                lensEnabled: Boolean(pair.lens),
                frame: {
                    barcode: "",
                    brand: pair.frame ?? "",
                    frameType: "",
                    colour: "",
                    warranty: "",
                    modelNumber: "",
                    series: "",
                    wholesalePrice: 0,
                    retailPrice: pair.framePrice ?? 0,
                },
                lens: {
                    barcode: "",
                    index: "",
                    material: "",
                    coating: "",
                    brand: pair.lens ?? "",
                    variant: "",
                    type: isContactLens ? "CONTACT_LENS" : "SINGLE_VISION",
                    tinted: Boolean(pair.tint),
                    tintDetails: pair.tint ?? "",
                    power: pair.contactLensPower ?? "",
                    wholesalePrice: 0,
                    retailPrice: pair.lensPrice ?? 0,
                    charges: pair.extraCharges ?? 0,
                    quantity: pair.quantity ?? 2,
                },
                discount: pair.discount ?? 0,
                isRx: pair.isRx ?? false,
                deliveryDate: dateTimeLocalValue(pair.deliveryDate ?? ""),
            } satisfies OrderPair;
        });
        const items = (order.items ?? []).map((item) => ({
            ...item,
            wholesalePrice: item.wholesalePrice ?? 0,
            name:
                item.name === "Other"
                    ? item.customName?.trim() || "Other"
                    : item.name,
        }));

        return {
            ...order,
            customerId: mainCustomer.customerId,
            contactNumber,
            contactCountry,
            familyMembers,
            pairs,
            items,
        };
    });
    const tabIds = legacy.tabIds.filter((id) =>
        orders.some((order) => order.id === id),
    );
    if (tabIds.length === 0) {
        const draft = createDraft(orders.length + 1);
        orders.push(draft);
        tabIds.push(draft.id);
    }
    return {
        version: 2,
        orders,
        tabIds,
        activeTabId: tabIds.includes(legacy.activeTabId ?? "")
            ? legacy.activeTabId!
            : tabIds[0],
    };
}

function loadWorkspace(): { workspace: Workspace; error: string } {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (!saved) {
            const legacySaved = localStorage.getItem(
                "bhargava-opticals.orders.v1",
            );
            if (!legacySaved) {
                return { workspace: createWorkspace(), error: "" };
            }
            const migrated = migrateLegacyWorkspace(JSON.parse(legacySaved));
            if (migrated) return { workspace: migrated, error: "" };
            return {
                workspace: createWorkspace(),
                error: "Saved order data could not be migrated. A new workspace was started.",
            };
        }

        const parsed = JSON.parse(saved) as Partial<Workspace>;
        if (
            parsed.version !== 2 ||
            !Array.isArray(parsed.orders) ||
            !Array.isArray(parsed.tabIds)
        ) {
            return {
                workspace: createWorkspace(),
                error: "Saved order data could not be read. A new workspace was started.",
            };
        }

        const orders = (parsed.orders as OrderRecord[]).map((order) => ({
            ...order,
            pairs: order.pairs.map((pair) => ({
                ...pair,
                deliveryDate: dateTimeLocalValue(pair.deliveryDate ?? ""),
                frame: {
                    ...pair.frame,
                    series: pair.frame.series ?? "",
                    wholesalePrice: pair.frame.wholesalePrice ?? 0,
                },
                lens: {
                    ...pair.lens,
                    wholesalePrice: pair.lens.wholesalePrice ?? 0,
                },
            })),
            items: order.items.map((item) => ({
                ...item,
                wholesalePrice: item.wholesalePrice ?? 0,
            })),
        }));
        const tabIds = parsed.tabIds.filter((id): id is string =>
            orders.some((order) => order.id === id),
        );
        if (tabIds.length === 0) {
            const draft = createDraft(orders.length + 1);
            orders.push(draft);
            tabIds.push(draft.id);
        }

        return {
            workspace: {
                version: 2,
                orders,
                tabIds,
                activeTabId: tabIds.includes(parsed.activeTabId ?? "")
                    ? parsed.activeTabId!
                    : tabIds[0],
            },
            error: "",
        };
    } catch {
        return {
            workspace: createWorkspace(),
            error: "Saved order data could not be loaded from this browser.",
        };
    }
}

const currency = (value: number) =>
    new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2,
    }).format(value);

const getItemDisplayName = (item: OrderItem) =>
    item.name.trim() || "Additional item";

const formatDate = (value?: string) => {
    if (!value) return "To be confirmed";
    const match = value.match(
        /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/,
    );
    if (!match) return "Date unavailable";

    const [, year, month, day, hours, minutes] = match;
    const date = new Date(
        Number(year),
        Number(month) - 1,
        Number(day),
        Number(hours ?? 0),
        Number(minutes ?? 0),
    );
    const dateText = new Intl.DateTimeFormat("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
    }).format(date);
    if (hours === undefined || minutes === undefined) return dateText;

    return `${dateText}, ${new Intl.DateTimeFormat("en-IN", {
        hour: "numeric",
        minute: "2-digit",
    }).format(date)}`;
};

const dateTimeLocalValue = (value: string) => {
    if (!value) return "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return `${value}T00:00`;
    return value.slice(0, 16);
};

const normalizeContactNumber = (number: string, country: CountryCode) =>
    `+${getCountryCallingCode(country)} ${number.trim()}`;

async function requestCustomerHistory(
    number: string,
    country: CountryCode,
): Promise<CustomerHistoryResponse> {
    if (!isValidPhoneNumber(number, country)) {
        throw new Error("Enter a valid contact number before fetching customer history.");
    }

    return apiRequest<CustomerHistoryResponse>("/prescription/customer-history", {
        method: "POST",
        body: JSON.stringify({
            contactNumber: normalizeContactNumber(number, country),
        }),
    });
}

async function requestCreateCustomer(
    customerName: string,
    number: string,
    country: CountryCode,
): Promise<CustomerCreateResponse> {
    const request: CustomerCreateRequest = {
        customerName,
        contactNumber: normalizeContactNumber(number, country),
        customerEmail: "",
        address: "",
    };

    return apiRequest<CustomerCreateResponse>("/customer/create", {
        method: "POST",
        body: JSON.stringify(request),
    });
}

async function requestFrameByBarcode(
    barcode: string,
): Promise<FrameLookupResponse> {
    return apiRequest<FrameLookupResponse>(
        `/frames/barcode/${encodeURIComponent(barcode)}`,
    );
}

async function requestLensByBarcode(
    barcode: string,
): Promise<LensLookupResponse> {
    return apiRequest<LensLookupResponse>(
        `/lenses/barcode/${encodeURIComponent(barcode)}`,
    );
}

async function requestPlaceOrder(
    order: OrderRecord,
): Promise<PlaceOrderResponse> {
    return apiRequest<PlaceOrderResponse>("/orders", {
        method: "POST",
        body: JSON.stringify(order),
    });
}

const prescriptionLabel = (prescription: CustomerPrescription) => {
    const date = new Date(prescription.testingTime);
    const testedAt = Number.isNaN(date.getTime())
        ? "Date unavailable"
        : date.toLocaleDateString("en-IN");
    return `#${prescription.prescriptionId} · ${prescription.prescriptionType.replaceAll("_", " ")} · ${testedAt}`;
};

function printOrderDocument(target: "slip" | "invoice") {
    const cleanup = () => document.body.removeAttribute("data-print-target");
    document.body.setAttribute("data-print-target", target);
    window.addEventListener("afterprint", cleanup, { once: true });
    window.print();
}

const getPairFrameTotal = (pair: OrderPair) =>
    pair.frameEnabled ? pair.frame.retailPrice : 0;
const getPairLensBaseTotal = (pair: OrderPair) =>
    !pair.lensEnabled
        ? 0
        : pair.lens.retailPrice *
          (pair.lens.type === "CONTACT_LENS"
              ? pair.lens.quantity
              : pair.lens.quantity / 2);
const getPairExtraTotal = (pair: OrderPair) =>
    pair.lensEnabled ? pair.lens.charges : 0;
const getPairLensTotal = (pair: OrderPair) =>
    getPairLensBaseTotal(pair) + getPairExtraTotal(pair);
const getPairDiscount = (pair: OrderPair) =>
    Math.min(
        pair.discount,
        getPairFrameTotal(pair) + getPairLensTotal(pair),
    );
const getPairTotal = (pair: OrderPair) =>
    Math.max(
        0,
        getPairFrameTotal(pair) + getPairLensTotal(pair) - getPairDiscount(pair),
    );

const getFrameLabel = (frame: FrameSelection) =>
    [frame.brand, frame.modelNumber, frame.frameType]
        .filter(Boolean)
        .join(" ") || frame.barcode || "Frame";
const getLensLabel = (lens: LensSelection) =>
    [lens.brand, lens.variant, lens.type.replaceAll("_", " ")]
        .filter(Boolean)
        .join(" ") || lens.barcode || "Lens";
const getPairDescription = (pair: OrderPair) =>
    [
        pair.frameEnabled ? getFrameLabel(pair.frame) : "",
        pair.lensEnabled
            ? `${getLensLabel(pair.lens)} × ${pair.lens.quantity}`
            : "",
    ]
        .filter(Boolean)
        .join(" + ") || "No products";
const getPairPrescription = (
    order: OrderRecord,
    pair: OrderPair,
): CustomerPrescription | undefined =>
    order.familyMembers
        .find((customer) => customer.customerId === pair.customerId)
        ?.prescriptions.find(
            (prescription) => prescription.prescriptionId === pair.prescriptionId,
        );
const prescriptionSummary = (
    order: OrderRecord,
    pair: OrderPair,
    index: number,
) => {
    const prescription = getPairPrescription(order, pair);
    if (!prescription) return `Pair ${index + 1}`;
    const eye = (sphere: number | null, cylinder: number | null, axis: number | null) =>
        [sphere, cylinder, axis].map((value) => value ?? "—").join(" / ");
    return `${prescription.prescriptionType.replaceAll("_", " ")} · R ${eye(prescription.rightSphere, prescription.rightCylinder, prescription.rightAxis)} · L ${eye(prescription.leftSphere, prescription.leftCylinder, prescription.leftAxis)}`;
};

function getOrderTotals(order: OrderRecord) {
    const frameTotal = order.pairs.reduce(
        (sum, pair) => sum + getPairFrameTotal(pair),
        0,
    );
    const extraTotal = order.pairs.reduce(
        (sum, pair) => sum + getPairExtraTotal(pair),
        0,
    );
    const lensBaseTotal = order.pairs.reduce(
        (sum, pair) => sum + getPairLensBaseTotal(pair),
        0,
    );
    const pairDiscountedTotal = order.pairs.reduce(
        (sum, pair) => sum + getPairTotal(pair),
        0,
    );
    const pairDiscount = order.pairs.reduce(
        (sum, pair) => sum + getPairDiscount(pair),
        0,
    );
    const itemTotal = order.items.reduce(
        (sum, item) => sum + item.quantity * item.price,
        0,
    );
    const grossSubtotal = frameTotal + lensBaseTotal + extraTotal + itemTotal;
    const subtotal = pairDiscountedTotal + itemTotal;
    const orderDiscount = Math.min(order.discount, subtotal);
    const taxableAmount = subtotal - orderDiscount;
    const tax = taxableAmount * (order.taxRate / 100);
    const total = taxableAmount + tax;
    const paid = order.payments.reduce((sum, payment) => sum + payment.amount, 0);

    return {
        frameTotal,
        lensTotal: lensBaseTotal,
        extraTotal,
        pairDiscount,
        itemTotal,
        grossSubtotal,
        subtotal,
        orderDiscount,
        tax,
        total,
        paid,
        balance: Math.max(0, total - paid),
    };
}

function statusLabel(status: OrderStatus) {
    switch (status) {
        case "MAKING_IN_PROGRESS":
            return "Making in progress";
        case "READY_FOR_PICKUP":
            return "Ready for pickup";
        case "DELIVERED":
            return "Delivered";
        default:
            return "Draft";
    }
}

function ProtectedPriceInput({
    label,
    value,
    disabled,
    onChange,
}: {
    label: string;
    value: number;
    disabled: boolean;
    onChange: (value: number) => void;
}) {
    const [revealed, setRevealed] = useState(false);

    return (
        <div className="order-field protected-price-field">
            <label>{label}</label>
            <div className="protected-price-control">
                <input
                    aria-label={label}
                    type={revealed ? "number" : "password"}
                    inputMode="decimal"
                    min={revealed ? 0 : undefined}
                    step={revealed ? "any" : undefined}
                    value={value}
                    disabled={disabled}
                    onChange={(event) =>
                        onChange(Math.max(0, Number(event.target.value) || 0))
                    }
                />
                <button
                    type="button"
                    className="reveal-price-btn"
                    aria-label={
                        revealed
                            ? "Release to hide wholesale price"
                            : "Hold to show wholesale price"
                    }
                    aria-pressed={revealed}
                    title="Hold to show wholesale price"
                    onPointerDown={() => setRevealed(true)}
                    onPointerUp={() => setRevealed(false)}
                    onPointerLeave={() => setRevealed(false)}
                    onPointerCancel={() => setRevealed(false)}
                    onKeyDown={(event) => {
                        if (event.key === " " || event.key === "Enter") {
                            event.preventDefault();
                            setRevealed(true);
                        }
                    }}
                    onKeyUp={() => setRevealed(false)}
                    onBlur={() => setRevealed(false)}
                >
                    {revealed ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
            </div>
        </div>
    );
}

export default function OrderPage() {
    const navigate = useNavigate();
    const location = useLocation();
    const [searchParams, setSearchParams] = useSearchParams();
    const [initialLoad] = useState(loadWorkspace);
    const [workspace, setWorkspace] = useState<Workspace>(initialLoad.workspace);
    const [notice, setNotice] = useState("");
    const [storageError, setStorageError] = useState(initialLoad.error);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [historyFetchedOrderId, setHistoryFetchedOrderId] = useState("");
    const [newFamilyOpen, setNewFamilyOpen] = useState(false);
    const [newFamilyName, setNewFamilyName] = useState("");
    const [advanceAmount, setAdvanceAmount] = useState("");
    const [advanceMethod, setAdvanceMethod] = useState<PaymentMethod>("CASH");
    const [pickupSlipSearch, setPickupSlipSearch] = useState("");
    const [pickupOrderId, setPickupOrderId] = useState("");
    const [pickupPaymentAmount, setPickupPaymentAmount] = useState("");
    const [pickupPaymentMethod, setPickupPaymentMethod] =
        useState<PaymentMethod>("CASH");
    const [frameSuggestionTarget, setFrameSuggestionTarget] =
        useState<FrameSuggestionTarget | null>(null);
    const [frameSuggestions, setFrameSuggestions] = useState<{
        pairId: string;
        field: FrameSuggestionField;
        query: string;
        options: string[];
    } | null>(null);
    const [frameEntrySteps, setFrameEntrySteps] = useState<Record<string, number>>({});
    const [lensSuggestionTarget, setLensSuggestionTarget] =
        useState<{ pairId: string; field: LensSuggestionField; query: string } | null>(
            null,
        );
    const [lensSuggestions, setLensSuggestions] = useState<{
        pairId: string;
        field: LensSuggestionField;
        query: string;
        options: string[];
    } | null>(null);
    const [lensEntrySteps, setLensEntrySteps] = useState<Record<string, number>>({});
    const [placingOrder, setPlacingOrder] = useState(false);
    const launchProcessed = useRef("");
    const launchPrescriptionId = Number(searchParams.get("prescriptionId")) || null;
    const launchState = location.state as OrderLaunchState | null;
    const activeOrder =
        workspace.orders.find((order) => order.id === workspace.activeTabId) ??
        workspace.orders[0];

    useEffect(() => {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
            setStorageError("");
        } catch {
            setStorageError("Changes could not be saved in this browser.");
        }
    }, [workspace]);

    useEffect(() => {
        if (!frameSuggestionTarget?.query.trim()) return;

        const pair = activeOrder.pairs.find(
            (entry) => entry.id === frameSuggestionTarget.pairId,
        );
        if (!pair) return;

        const controller = new AbortController();
        const timeout = window.setTimeout(() => {
            const params = new URLSearchParams({
                query: frameSuggestionTarget.query,
                field: frameSuggestionTarget.field,
            });
            if (frameSuggestionTarget.field !== "brand" && pair.frame.brand) {
                params.set("brand", pair.frame.brand.trim());
            }
            if (
                ["modelNumber", "series"].includes(frameSuggestionTarget.field) &&
                pair.frame.frameType
            ) {
                params.set("frameType", pair.frame.frameType.trim());
            }
            if (
                frameSuggestionTarget.field === "series" &&
                pair.frame.modelNumber
            ) {
                params.set("modelNumber", pair.frame.modelNumber.trim());
            }

            void apiRequest<CatalogSuggestionResponse>(
                `/frames/suggestions?${params.toString()}`,
                { signal: controller.signal },
            )
                .then((response) => {
                    setFrameSuggestions({
                        pairId: frameSuggestionTarget.pairId,
                        field: frameSuggestionTarget.field,
                        query: frameSuggestionTarget.query,
                        options: response.options,
                    });
                })
                .catch((error: unknown) => {
                    if (controller.signal.aborted) return;
                    setFrameSuggestions(null);
                    setNotice(
                        error instanceof Error
                            ? error.message
                            : "Unable to load frame suggestions.",
                    );
                });
        }, 250);

        return () => {
            window.clearTimeout(timeout);
            controller.abort();
        };
    }, [activeOrder.id, activeOrder.pairs, frameSuggestionTarget]);

    useEffect(() => {
        if (!lensSuggestionTarget?.query.trim()) return;

        const pair = activeOrder.pairs.find(
            (entry) => entry.id === lensSuggestionTarget.pairId,
        );
        if (!pair) return;

        const controller = new AbortController();
        const timeout = window.setTimeout(() => {
            const params = new URLSearchParams({
                query: lensSuggestionTarget.query,
                field: lensSuggestionTarget.field,
            });
            if (lensSuggestionTarget.field !== "brand" && pair.lens.brand) {
                params.set("brand", pair.lens.brand.trim());
            }
            if (
                ["material", "index", "coating", "type"].includes(
                    lensSuggestionTarget.field,
                ) &&
                pair.lens.variant
            ) {
                params.set("variant", pair.lens.variant.trim());
            }
            if (
                ["index", "coating", "type"].includes(lensSuggestionTarget.field) &&
                pair.lens.material
            ) {
                params.set("material", pair.lens.material.trim());
            }
            if (
                ["coating", "type"].includes(lensSuggestionTarget.field) &&
                pair.lens.index
            ) {
                params.set("index", pair.lens.index.trim());
            }
            if (lensSuggestionTarget.field === "type" && pair.lens.coating) {
                params.set("coating", pair.lens.coating.trim());
            }

            void apiRequest<CatalogSuggestionResponse>(
                `/lenses/suggestions?${params.toString()}`,
                { signal: controller.signal },
            )
                .then((response) => {
                    setLensSuggestions({
                        pairId: lensSuggestionTarget.pairId,
                        field: lensSuggestionTarget.field,
                        query: lensSuggestionTarget.query,
                        options: response.options,
                    });
                })
                .catch((error: unknown) => {
                    if (controller.signal.aborted) return;
                    setLensSuggestions(null);
                    setNotice(
                        error instanceof Error
                            ? error.message
                            : "Unable to load lens suggestions.",
                    );
                });
        }, 250);

        return () => {
            window.clearTimeout(timeout);
            controller.abort();
        };
    }, [activeOrder.id, activeOrder.pairs, lensSuggestionTarget]);

    const mode = searchParams.get("view") === "pickup" ? "pickup" : "orders";
    const isDraft = activeOrder.status === "DRAFT";
    const totals = getOrderTotals(activeOrder);
    const tabs = workspace.tabIds
        .map((id) => workspace.orders.find((order) => order.id === id))
        .filter((order): order is OrderRecord => Boolean(order));
    const people = activeOrder.familyMembers.map((customer) => ({
        id: customer.customerId,
        name: customer.customerName,
    }));
    const pickupOrder = workspace.orders.find(
        (order) => order.id === pickupOrderId,
    );
    const pickupTotals = pickupOrder ? getOrderTotals(pickupOrder) : null;

    const updateOrder = (orderId: string, updates: Partial<OrderRecord>) => {
        setWorkspace((previous) => ({
            ...previous,
            orders: previous.orders.map((order) =>
                order.id === orderId ? { ...order, ...updates } : order,
            ),
        }));
    };

    const updateActiveOrder = (updates: Partial<OrderRecord>) =>
        updateOrder(activeOrder.id, updates);

    useEffect(() => {
        if (location.pathname !== "/orders/new") return;
        const launchKey = `${location.key}:${launchPrescriptionId ?? ""}`;
        if (launchProcessed.current === launchKey) return;
        launchProcessed.current = launchKey;

        const enteredNumber = launchState?.contactNumber ?? "";
        const parsedNumber = parsePhoneNumberFromString(enteredNumber);
        const contactCountry = parsedNumber?.country ?? "IN";
        const contactNumber =
            parsedNumber?.nationalNumber ?? enteredNumber.replace(/\D/g, "");
        const prescriptionId = launchPrescriptionId;
        const preferredCustomerId = launchState?.customerId ?? null;
        const draft = createDraft(workspace.orders.length + 1);
        draft.contactNumber = contactNumber;
        draft.contactCountry = contactCountry;
        draft.customerId = preferredCustomerId;
        draft.customerName = launchState?.customerName ?? "";
        if (prescriptionId) {
            draft.pairs = [createPair(preferredCustomerId, prescriptionId)];
        }

        setWorkspace((previous) => ({
            ...previous,
            orders: [...previous.orders, draft],
            tabIds: [...previous.tabIds, draft.id],
            activeTabId: draft.id,
        }));
        setNotice("");
        navigate("/orders", { replace: true, state: null });

        if (contactNumber && isValidPhoneNumber(contactNumber, contactCountry)) {
            void requestCustomerHistory(contactNumber, contactCountry)
                .then((response) => {
                    const familyMembers = response.customers ?? [];
                    const prescriptionOwner = familyMembers.find((customer) =>
                        customer.prescriptions.some(
                            (prescription) =>
                                prescription.prescriptionId === prescriptionId,
                        ),
                    );
                    const customer =
                        familyMembers.find(
                            (member) =>
                                member.customerId === preferredCustomerId,
                        ) ??
                        prescriptionOwner ??
                        (familyMembers.length === 1
                            ? familyMembers[0]
                            : undefined);
                    setWorkspace((previous) => ({
                        ...previous,
                        orders: previous.orders.map((order) =>
                            order.id !== draft.id
                                ? order
                                : {
                                      ...order,
                                      familyMembers,
                                      ...(customer
                                          ? {
                                                customerId: customer.customerId,
                                                customerName:
                                                    customer.customerName,
                                            }
                                          : {}),
                                      pairs: order.pairs.map((pair) =>
                                          prescriptionOwner
                                              ? {
                                                    ...pair,
                                                    customerId:
                                                        prescriptionOwner.customerId,
                                                }
                                              : pair,
                                      ),
                                  },
                        ),
                    }));
                    setHistoryFetchedOrderId(draft.id);
                })
                .catch((error: unknown) => {
                    setNotice(
                        error instanceof Error
                            ? error.message
                            : "Unable to fetch customer history.",
                    );
                });
        }
    }, [
        launchPrescriptionId,
        launchState,
        location.key,
        location.pathname,
        navigate,
        workspace.orders.length,
    ]);

    const addDraft = () => {
        const draft = createDraft(workspace.orders.length + 1);
        setWorkspace((previous) => ({
            ...previous,
            orders: [...previous.orders, draft],
            tabIds: [...previous.tabIds, draft.id],
            activeTabId: draft.id,
        }));
        setNotice("");
        setHistoryFetchedOrderId("");
        setSearchParams({});
    };

    const closeTab = (order: OrderRecord) => {
        const remainingTabs = workspace.tabIds.filter((id) => id !== order.id);
        const nextActiveId = remainingTabs[
            Math.max(0, workspace.tabIds.indexOf(order.id) - 1)
        ];
        setWorkspace((previous) => {
            const tabIds = previous.tabIds.filter((id) => id !== order.id);
            let orders = previous.orders;
            if (order.status === "DRAFT") {
                orders = orders.filter((record) => record.id !== order.id);
            }
            if (tabIds.length === 0) {
                const freshDraft = createDraft(orders.length + 1);
                orders = [...orders, freshDraft];
                tabIds.push(freshDraft.id);
            }
            const activeTabId =
                previous.activeTabId === order.id
                    ? tabIds[Math.max(0, previous.tabIds.indexOf(order.id) - 1)]
                    : previous.activeTabId;
            return { ...previous, orders, tabIds, activeTabId };
        });
    };

    const addPair = () =>
        updateActiveOrder({
            pairs: [
                ...activeOrder.pairs,
                createPair(activeOrder.customerId),
            ],
        });

    const updatePair = (pairId: string, updates: Partial<OrderPair>) =>
        updateActiveOrder({
            pairs: activeOrder.pairs.map((pair) =>
                pair.id === pairId ? { ...pair, ...updates } : pair,
            ),
        });

    const updateFrameField = (
        pairId: string,
        field: FrameSuggestionField,
        value: string,
    ) => {
        const pair = activeOrder.pairs.find((entry) => entry.id === pairId);
        if (!pair) return;

        const frame = { ...pair.frame, [field]: value };
        if (value !== pair.frame[field] && field === "brand") {
            frame.frameType = "";
            frame.modelNumber = "";
            frame.series = "";
        } else if (value !== pair.frame[field] && field === "frameType") {
            frame.modelNumber = "";
            frame.series = "";
        } else if (value !== pair.frame[field] && field === "modelNumber") {
            frame.series = "";
        }
        updatePair(pairId, { frame });
    };

    const updateLensField = (
        pairId: string,
        field: LensSuggestionField,
        value: string,
    ) => {
        const pair = activeOrder.pairs.find((entry) => entry.id === pairId);
        if (!pair) return;

        const lens = { ...pair.lens, [field]: value };
        const hierarchy: LensSuggestionField[] = [
            "brand",
            "variant",
            "material",
            "index",
            "coating",
            "type",
        ];
        if (value !== pair.lens[field]) {
            const changedIndex = hierarchy.indexOf(field);
            for (const laterField of hierarchy.slice(changedIndex + 1)) {
                lens[laterField] = "";
            }
        }
        updatePair(pairId, { lens });
    };

    const frameEntryStep = (pair: OrderPair) =>
        frameEntrySteps[pair.id] ??
        (pair.frame.series.trim()
            ? 4
            : pair.frame.modelNumber.trim()
              ? 3
              : pair.frame.frameType.trim()
                ? 2
                : pair.frame.brand.trim()
                  ? 1
                  : 0);

    const lensEntryStep = (pair: OrderPair) =>
        lensEntrySteps[pair.id] ??
        (pair.lens.coating.trim()
            ? 5
            : pair.lens.index.trim()
              ? 4
              : pair.lens.material.trim()
                ? 3
                : pair.lens.variant.trim()
                  ? 2
                  : pair.lens.brand.trim()
                    ? 1
                    : 0);

    const setFrameEntryStep = (pairId: string, step: number) =>
        setFrameEntrySteps((previous) => ({
            ...previous,
            [pairId]: step,
        }));

    const setLensEntryStep = (pairId: string, step: number) =>
        setLensEntrySteps((previous) => ({
            ...previous,
            [pairId]: step,
        }));

    const focusProductField = (id: string) => {
        window.requestAnimationFrame(() => {
            document.getElementById(id)?.focus();
        });
    };

    const lookupFrameByBarcode = async (
        pair: OrderPair,
        enteredBarcode = pair.frame.barcode,
    ) => {
        const barcode = enteredBarcode.trim();
        if (!barcode) return;

        setNotice("");
        setFrameSuggestions(null);
        try {
            const response = await requestFrameByBarcode(barcode);
            if (!response.frame) {
                setNotice(
                    "No frame found for this barcode. Enter the frame details.",
                );
                setFrameEntryStep(pair.id, 0);
                focusProductField(`frame-brand-${pair.id}`);
                return;
            }
            updatePair(pair.id, { frame: response.frame });
            setFrameEntryStep(pair.id, 4);
            setFrameSuggestionTarget(null);
            setNotice("Frame details loaded from the catalog.");
        } catch (error) {
            setNotice(
                error instanceof Error
                    ? error.message
                    : "Unable to look up this frame barcode.",
            );
        }
    };

    const lookupLensByBarcode = async (
        pair: OrderPair,
        enteredBarcode = pair.lens.barcode,
    ) => {
        const barcode = enteredBarcode.trim();
        if (!barcode) return;

        setNotice("");
        setLensSuggestions(null);
        setLensSuggestionTarget(null);
        try {
            const response = await requestLensByBarcode(barcode);
            if (!response.lens) {
                setNotice(
                    "No lens found for this barcode. Enter the lens details.",
                );
                setLensEntryStep(pair.id, 0);
                focusProductField(`lens-brand-${pair.id}`);
                return;
            }
            updatePair(pair.id, { lens: response.lens });
            setLensEntryStep(pair.id, 6);
            setLensSuggestionTarget(null);
            setNotice("Lens details loaded from the catalog.");
        } catch (error) {
            setNotice(
                error instanceof Error
                    ? error.message
                    : "Unable to look up this lens barcode.",
            );
        }
    };

    const addItem = () =>
        updateActiveOrder({
            items: [
                ...activeOrder.items,
                {
                    id: makeId(),
                    name: "",
                    quantity: 1,
                    wholesalePrice: 0,
                    price: 0,
                },
            ],
        });

    const updateItem = (itemId: string, updates: Partial<OrderItem>) =>
        updateActiveOrder({
            items: activeOrder.items.map((item) =>
                item.id === itemId ? { ...item, ...updates } : item,
            ),
        });

    const fetchFamilyHistory = async (
        order: OrderRecord,
        preferredCustomerId?: number,
        preferredPrescriptionId?: number,
    ) => {
        setHistoryLoading(true);
        setNotice("");
        try {
            const response = await requestCustomerHistory(
                order.contactNumber,
                order.contactCountry,
            );
            const familyMembers = response.customers ?? [];
            const prescriptionOwner = familyMembers.find((customer) =>
                customer.prescriptions.some(
                    (prescription) =>
                        prescription.prescriptionId === preferredPrescriptionId,
                ),
            );
            const selectedCustomer =
                familyMembers.find(
                    (customer) =>
                        customer.customerId ===
                        (preferredCustomerId ?? order.customerId),
                ) ??
                prescriptionOwner ??
                (familyMembers.length === 1 ? familyMembers[0] : undefined);

            updateOrder(order.id, {
                familyMembers,
                ...(selectedCustomer
                    ? {
                          customerId: selectedCustomer.customerId,
                          customerName: selectedCustomer.customerName,
                      }
                    : {}),
                pairs: order.pairs.map((pair) => {
                    if (!pair.prescriptionId) return pair;
                    const owner = familyMembers.find((customer) =>
                        customer.prescriptions.some(
                            (prescription) =>
                                prescription.prescriptionId ===
                                pair.prescriptionId,
                        ),
                    );
                    return owner
                        ? { ...pair, customerId: owner.customerId }
                        : pair;
                }),
            });
            setHistoryFetchedOrderId(order.id);
            setNotice(
                familyMembers.length
                    ? `Found ${familyMembers.length} customer record${familyMembers.length === 1 ? "" : "s"} for this contact.`
                    : "No customer records found. Add the customer as a family member below.",
            );
        } catch (error) {
            setNotice(
                error instanceof Error
                    ? error.message
                    : "Unable to fetch customer history.",
            );
        } finally {
            setHistoryLoading(false);
        }
    };

    const handleFetchFamilyHistory = () =>
        void fetchFamilyHistory(activeOrder);

    const selectCustomer = (customerId: number | null) => {
        const customer = activeOrder.familyMembers.find(
            (member) => member.customerId === customerId,
        );
        updateActiveOrder({
            customerId,
            customerName: customer?.customerName ?? "",
            pairs: activeOrder.pairs.map((pair) =>
                pair.customerId === activeOrder.customerId
                    ? { ...pair, customerId, prescriptionId: null }
                    : pair,
            ),
        });
    };

    const addFamilyMember = async () => {
        const name = newFamilyName.trim();
        if (!name) {
            setNotice("Enter a family member name.");
            return;
        }
        if (!isValidPhoneNumber(activeOrder.contactNumber, activeOrder.contactCountry)) {
            setNotice("Enter a valid contact number before adding a family member.");
            return;
        }

        setHistoryLoading(true);
        setNotice("");
        try {
            const created = await requestCreateCustomer(
                name,
                activeOrder.contactNumber,
                activeOrder.contactCountry,
            );
            const response = await requestCustomerHistory(
                activeOrder.contactNumber,
                activeOrder.contactCountry,
            );
            const familyMembers = response.customers ?? [];
            const selectedCustomer =
                familyMembers.find(
                    (customer) => String(customer.customerId) === created.customerId,
                ) ??
                familyMembers.find((customer) => customer.customerName === name);
            updateOrder(activeOrder.id, {
                familyMembers,
                ...(selectedCustomer
                    ? {
                          customerId: selectedCustomer.customerId,
                          customerName: selectedCustomer.customerName,
                      }
                    : {}),
            });
            setHistoryFetchedOrderId(activeOrder.id);
            setNewFamilyName("");
            setNewFamilyOpen(false);
            setNotice(
                created.status === "Already Exist"
                    ? "That customer already exists and has been selected."
                    : "Family member added and selected.",
            );
        } catch (error) {
            setNotice(
                error instanceof Error
                    ? error.message
                    : "Unable to add this family member.",
            );
        } finally {
            setHistoryLoading(false);
        }
    };

    const addPayment = (order: OrderRecord, amount: number, method: PaymentMethod) => {
        if (!Number.isFinite(amount) || amount <= 0) {
            setNotice("Enter a payment amount greater than zero.");
            return false;
        }
        const orderTotals = getOrderTotals(order);
        if (amount > orderTotals.balance + 0.001) {
            setNotice(`Payment cannot exceed the remaining ${currency(orderTotals.balance)}.`);
            return false;
        }
        const payment: Payment = {
            id: makeId(),
            amount,
            method,
            paidAt: new Date().toISOString(),
        };
        updateOrder(order.id, { payments: [...order.payments, payment] });
        setNotice("Payment recorded.");
        return true;
    };

    const placeOrder = async () => {
        if (placingOrder) return;
        const hasProducts = activeOrder.pairs.some(
            (pair) =>
                (pair.frameEnabled &&
                    (pair.frame.barcode ||
                        pair.frame.brand ||
                        pair.frame.modelNumber)) ||
                (pair.lensEnabled &&
                    (pair.lens.barcode ||
                        pair.lens.brand ||
                        pair.lens.variant)),
        ) || activeOrder.items.some((item) =>
            Boolean(item.name.trim()),
        );
        if (
            activeOrder.customerId === null ||
            !activeOrder.customerName.trim() ||
            !isValidPhoneNumber(
                activeOrder.contactNumber,
                activeOrder.contactCountry,
            )
        ) {
            setNotice("Select a customer and enter a valid contact number before placing this order.");
            return;
        }
        if (!hasProducts) {
            setNotice("Add at least one frame, lens, or other product.");
            return;
        }
        if (
            activeOrder.pairs.some(
                (pair) =>
                    (!pair.frameEnabled && !pair.lensEnabled) ||
                    (pair.frameEnabled &&
                        !(
                            pair.frame.barcode.trim() ||
                            pair.frame.brand.trim() ||
                            pair.frame.modelNumber.trim()
                        )) ||
                    (pair.lensEnabled &&
                        !(
                            pair.lens.barcode.trim() ||
                            pair.lens.brand.trim() ||
                            pair.lens.variant.trim()
                        )) ||
                    pair.customerId === null ||
                    !pair.deliveryDate,
            )
        ) {
            setNotice("Each pair needs a customer, at least one identified product, and an estimated delivery date.");
            return;
        }
        if (totals.paid + 0.001 < activeOrder.requiredAdvance) {
            setNotice(
                `Required advance is ${currency(activeOrder.requiredAdvance)}. Record the remaining advance before placing the order.`,
            );
            return;
        }
        if (totals.paid > totals.total + 0.001) {
            setNotice("Recorded payments cannot exceed the order total.");
            return;
        }
        const incompleteFrame = activeOrder.pairs.find(
            (pair) =>
                pair.frameEnabled &&
                (!pair.frame.brand.trim() ||
                    !pair.frame.frameType.trim() ||
                    !pair.frame.modelNumber.trim() ||
                    !pair.frame.series.trim()),
        );
        if (incompleteFrame) {
            const pairNumber =
                activeOrder.pairs.findIndex((pair) => pair.id === incompleteFrame.id) +
                1;
            setNotice(
                `Complete the brand, frame type, model number, and series for Pair ${pairNumber} before placing the order.`,
            );
            return;
        }
        const incompleteLens = activeOrder.pairs.find(
            (pair) =>
                pair.lensEnabled &&
                (!pair.lens.brand.trim() ||
                    !pair.lens.variant.trim() ||
                    !pair.lens.material.trim() ||
                    !pair.lens.index.trim() ||
                    !pair.lens.type.trim()),
        );
        if (incompleteLens) {
            const pairNumber =
                activeOrder.pairs.findIndex((pair) => pair.id === incompleteLens.id) +
                1;
            setNotice(
                `Complete the brand, variant, material, index, and lens type for Pair ${pairNumber} before placing the order.`,
            );
            return;
        }
        setPlacingOrder(true);
        setNotice("");
        try {
            const result = await requestPlaceOrder(activeOrder);
            updateOrder(activeOrder.id, {
                status: "MAKING_IN_PROGRESS",
                orderId: result.orderId,
                deliverySlipId: result.deliverySlipId,
            });
            setNotice(
                "Order placed. Frame and lens catalogs checked and delivery slip generated.",
            );
        } catch (error) {
            setNotice(
                error instanceof Error
                    ? error.message
                    : "Unable to save frame details. The order was not placed.",
            );
        } finally {
            setPlacingOrder(false);
        }
    };

    const markReady = (order: OrderRecord) => {
        updateOrder(order.id, { status: "READY_FOR_PICKUP" });
        setNotice("Order marked ready for pickup.");
    };

    const markDelivered = (order: OrderRecord) => {
        const orderTotals = getOrderTotals(order);
        if (order.status !== "READY_FOR_PICKUP") {
            setNotice("Only orders marked ready for pickup can be delivered.");
            return;
        }
        if (orderTotals.balance > 0.001) {
            setNotice(`Collect the remaining ${currency(orderTotals.balance)} before delivery.`);
            return;
        }
        updateOrder(order.id, { status: "DELIVERED" });
        setNotice("Delivery completed. The order is now eligible for invoicing.");
    };

    const generateInvoice = (order: OrderRecord) => {
        const orderTotals = getOrderTotals(order);
        if (order.status !== "DELIVERED" || orderTotals.balance > 0.001) {
            setNotice("Invoice can be generated only after delivery and full payment.");
            return;
        }
        if (order.invoiceId) {
            setNotice(`Invoice ${order.invoiceId} has already been generated.`);
            return;
        }
        updateOrder(order.id, {
            invoiceId: `INV-${Date.now().toString().slice(-8)}`,
            invoiceGeneratedAt: new Date().toISOString(),
        });
        setNotice("Combined invoice generated.");
    };

    const findPickupOrder = () => {
        const match = workspace.orders.find(
            (order) =>
                order.deliverySlipId?.toLowerCase() ===
                pickupSlipSearch.trim().toLowerCase(),
        );
        setPickupOrderId(match?.id ?? "");
        setNotice(match ? "" : "No order was found for that delivery slip ID.");
    };

    const openOrderTab = (order: OrderRecord) => {
        setWorkspace((previous) => ({
            ...previous,
            tabIds: previous.tabIds.includes(order.id)
                ? previous.tabIds
                : [...previous.tabIds, order.id],
            activeTabId: order.id,
        }));
        setSearchParams({});
    };

    const setPageMode = (nextMode: "orders" | "pickup") => {
        setSearchParams(nextMode === "pickup" ? { view: "pickup" } : {});
        setNotice("");
    };

    return (
        <main className="order-page">
            <header className="order-header">
                <div>
                    <span className="order-eyebrow">STORE WORKSPACE / SALES</span>
                    <h1>Orders &amp; deliveries</h1>
                    <p>Create orders, track workshop progress, and complete customer pickups.</p>
                </div>
                <div className="order-header-actions">
                    <button
                        className="back-dashboard-btn"
                        onClick={() => navigate("/dashboard")}
                    >
                        <ArrowLeft size={16} /> Back to dashboard
                    </button>
                    <button
                        className="view-switch"
                        onClick={() => navigate("/sales")}
                    >
                        <CircleDollarSign size={16} /> View Sales
                    </button>
                    <button
                        className={`view-switch ${mode === "orders" ? "selected" : ""}`}
                        onClick={() => setPageMode("orders")}
                    >
                        <ShoppingBag size={16} /> Orders
                    </button>
                    <button
                        className={`view-switch ${mode === "pickup" ? "selected" : ""}`}
                        onClick={() => setPageMode("pickup")}
                    >
                        <BadgeCheck size={16} /> Customer collect
                    </button>
                    {mode === "orders" && (
                        <button className="new-order-btn" onClick={addDraft}>
                            <Plus size={18} /> New order
                        </button>
                    )}
                </div>
            </header>

            {storageError && <div className="order-notice error" role="alert">{storageError}</div>}
            {notice && (
                <div className={`order-notice ${notice.includes("could not") || notice.includes("cannot") || notice.includes("No order") || notice.includes("Enter") || notice.includes("need") || notice.includes("before") || notice.includes("only") || notice.includes("at least") ? "error" : "success"}`} role="status">
                    <span>{notice}</span>
                    <button aria-label="Dismiss message" onClick={() => setNotice("")}><X size={16} /></button>
                </div>
            )}

            <section className="order-metrics" aria-label="Order status summary">
                {([
                    ["Drafts", workspace.orders.filter((order) => order.status === "DRAFT").length, "draft"],
                    ["In workshop", workspace.orders.filter((order) => order.status === "MAKING_IN_PROGRESS").length, "making"],
                    ["Ready for pickup", workspace.orders.filter((order) => order.status === "READY_FOR_PICKUP").length, "ready"],
                    ["Delivered", workspace.orders.filter((order) => order.status === "DELIVERED").length, "delivered"],
                ] as const).map(([label, count, kind]) => (
                    <div className="order-metric" key={kind}>
                        <span className={`metric-dot ${kind}`} />
                        <span>{label}</span>
                        <strong>{count}</strong>
                    </div>
                ))}
            </section>

            {mode === "pickup" ? (
                <section className="pickup-workspace">
                    <div className="order-section pickup-search-section">
                        <div className="section-heading">
                            <div className="section-icon"><Search size={18} /></div>
                            <div>
                                <h2>Find a delivery slip</h2>
                                <p>Enter the slip ID to check pickup status and balance.</p>
                            </div>
                        </div>
                        <form className="pickup-search" onSubmit={(event) => { event.preventDefault(); findPickupOrder(); }}>
                            <input
                                aria-label="Delivery slip ID"
                                placeholder="e.g. DS-1234567-A1B2"
                                value={pickupSlipSearch}
                                onChange={(event) => setPickupSlipSearch(event.target.value)}
                            />
                            <button className="place-order-btn" type="submit"><Search size={16} /> Find slip</button>
                        </form>
                    </div>

                    {pickupOrder && pickupTotals && (
                        <PickupPanel
                            order={pickupOrder}
                            totals={pickupTotals}
                            paymentAmount={pickupPaymentAmount}
                            paymentMethod={pickupPaymentMethod}
                            onAmountChange={setPickupPaymentAmount}
                            onMethodChange={setPickupPaymentMethod}
                            onReady={() => markReady(pickupOrder)}
                            onRecordPayment={() => {
                                const amount = Number(pickupPaymentAmount);
                                if (addPayment(pickupOrder, amount, pickupPaymentMethod)) {
                                    setPickupPaymentAmount("");
                                }
                            }}
                            onDeliver={() => markDelivered(pickupOrder)}
                            onGenerateInvoice={() => generateInvoice(pickupOrder)}
                            onPrintInvoice={() => printOrderDocument("invoice")}
                        />
                    )}

                    <section className="order-section pickup-queue">
                        <div className="section-heading">
                            <div className="section-icon"><Clock3 size={18} /></div>
                            <div>
                                <h2>Placed orders &amp; delivery slips</h2>
                                <p>Select any order to review its status, balance, and pickup actions.</p>
                            </div>
                        </div>
                        {workspace.orders.filter((order) => order.status !== "DRAFT").length === 0 ? (
                            <p className="muted-copy">Placed orders will appear here.</p>
                        ) : (
                            <div className="pickup-list">
                                {workspace.orders.filter((order) => order.status !== "DRAFT").map((order) => {
                                    const orderTotals = getOrderTotals(order);
                                    return (
                                        <button
                                            className={`pickup-list-row ${pickupOrderId === order.id ? "current" : ""}`}
                                            key={order.id}
                                            onClick={() => {
                                                setPickupOrderId(order.id);
                                                setPickupSlipSearch(order.deliverySlipId ?? "");
                                            }}
                                        >
                                            <span><strong>{order.customerName}</strong><small>{order.deliverySlipId}</small></span>
                                            <span className={`status-pill ${order.status.toLowerCase()}`}>{statusLabel(order.status)}</span>
                                            <span className="pickup-row-balance">{currency(orderTotals.balance)} due</span>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </section>
                </section>
            ) : (
                <>
                    <nav className="order-tabs" aria-label="Open orders">
                        {tabs.map((order) => (
                            <div
                                key={order.id}
                                className={`order-tab ${workspace.activeTabId === order.id ? "active" : ""}`}
                            >
                                <button
                                    className="order-tab-select"
                                    onClick={() => {
                                        setWorkspace((previous) => ({ ...previous, activeTabId: order.id }));
                                    }}
                                >
                                    <UserRound size={15} />
                                    <span className="order-tab-label">{order.customerName || order.title}</span>
                                    {order.status !== "DRAFT" && <span className={`tab-status ${order.status.toLowerCase()}`} />}
                                </button>
                                <button
                                    className="order-tab-close"
                                    title={order.status === "DRAFT" ? "Discard draft" : "Close tab"}
                                    aria-label={order.status === "DRAFT" ? "Discard draft" : "Close order tab"}
                                    onClick={() => closeTab(order)}
                                >
                                    <X size={14} />
                                </button>
                            </div>
                        ))}
                        <button className="order-tab-add" onClick={addDraft} title="Open new order">
                            <Plus size={18} />
                        </button>
                    </nav>

                    <div className="order-content" aria-busy={placingOrder} inert={placingOrder}>
                                    <section className="order-section">
                                        <div className="section-heading">
                                            <div className="section-icon"><UserRound size={18} /></div>
                                            <div>
                                                <h2>Customer &amp; family</h2>
                                                <p>Find customer records by phone number. Each family member is a separate customer record.</p>
                                            </div>
                                            {!isDraft && <span className={`status-pill ${activeOrder.status.toLowerCase()}`}>{statusLabel(activeOrder.status)}</span>}
                                        </div>

                                        <div className="order-grid customer-grid">
                                            <div className="order-field">
                                                <label htmlFor="customer-country">Country</label>
                                                <select
                                                    id="customer-country"
                                                    value={activeOrder.contactCountry}
                                                    disabled={!isDraft}
                                                    onChange={(event) => {
                                                        updateActiveOrder({
                                                            contactCountry: event.target.value as CountryCode,
                                                            contactNumber: "",
                                                            customerId: null,
                                                            customerName: "",
                                                            familyMembers: [],
                                                            pairs: activeOrder.pairs.map((pair) => ({
                                                                ...pair,
                                                                customerId: null,
                                                                prescriptionId: null,
                                                            })),
                                                        });
                                                        setHistoryFetchedOrderId("");
                                                    }}
                                                >
                                                    {COUNTRY_CODES.map(({ country, name, code }) => (
                                                        <option value={country} key={country}>{name} ({code})</option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div className="order-field">
                                                <label htmlFor="customer-phone">Contact number</label>
                                                <input
                                                    id="customer-phone"
                                                    inputMode="tel"
                                                    placeholder="Phone number"
                                                    value={activeOrder.contactNumber}
                                                    disabled={!isDraft}
                                                    onChange={(event) => {
                                                        const number = event.target.value.replace(/\D/g, "");
                                                        updateActiveOrder({
                                                            contactNumber: number,
                                                            customerId: null,
                                                            customerName: "",
                                                            familyMembers: [],
                                                            pairs: activeOrder.pairs.map((pair) => ({
                                                                ...pair,
                                                                customerId: null,
                                                                prescriptionId: null,
                                                            })),
                                                        });
                                                        setHistoryFetchedOrderId("");
                                                    }}
                                                />
                                            </div>
                                            <div className="customer-add-action">
                                                <button
                                                    className="outline-action"
                                                    onClick={handleFetchFamilyHistory}
                                                    disabled={!isDraft || historyLoading}
                                                >
                                                    <Search size={16} /> {historyLoading ? "Loading..." : "Find customer"}
                                                </button>
                                            </div>
                                            <div className="order-field">
                                                <label htmlFor="order-customer">Order customer</label>
                                                <select
                                                    id="order-customer"
                                                    value={activeOrder.customerId ?? ""}
                                                    disabled={!isDraft || people.length === 0}
                                                    onChange={(event) => selectCustomer(
                                                        event.target.value ? Number(event.target.value) : null,
                                                    )}
                                                >
                                                    <option value="">Select a customer</option>
                                                    {people.map((person) => (
                                                        <option value={person.id} key={person.id}>{person.name}</option>
                                                    ))}
                                                </select>
                                            </div>
                                        </div>

                                        {historyFetchedOrderId === activeOrder.id && (
                                            <div className="family-heading">
                                                <div><Users size={17} /><strong>Customer records for this number</strong><span>Assign every pair to the correct family member.</span></div>
                                                <span className="family-count">{people.length} records</span>
                                            </div>
                                        )}
                                        {activeOrder.familyMembers.map((member) => (
                                            <div className="family-row" key={member.customerId}>
                                                <span className="family-avatar">{member.customerName.charAt(0).toUpperCase()}</span>
                                                <strong>{member.customerName}</strong>
                                                <span>{member.prescriptions.length} prescription{member.prescriptions.length === 1 ? "" : "s"}</span>
                                                {isDraft && (
                                                    <button
                                                        className="save-draft-btn"
                                                        onClick={() => selectCustomer(member.customerId)}
                                                    >
                                                        Select
                                                    </button>
                                                )}
                                            </div>
                                        ))}
                                        {isDraft && (
                                            <div className="family-add">
                                                {newFamilyOpen ? (
                                                    <>
                                                        <input
                                                            aria-label="Family member name"
                                                            placeholder="New customer / family member name"
                                                            value={newFamilyName}
                                                            onChange={(event) => setNewFamilyName(event.target.value)}
                                                        />
                                                        <button
                                                            className="outline-action"
                                                            onClick={() => void addFamilyMember()}
                                                            disabled={historyLoading}
                                                        >
                                                            <Plus size={15} /> {historyLoading ? "Saving..." : "Create family customer"}
                                                        </button>
                                                        <button className="save-draft-btn" onClick={() => setNewFamilyOpen(false)}>Cancel</button>
                                                    </>
                                                ) : (
                                                    <button
                                                        className="outline-action"
                                                        onClick={() => setNewFamilyOpen(true)}
                                                        disabled={!isValidPhoneNumber(activeOrder.contactNumber, activeOrder.contactCountry)}
                                                    >
                                                        <Plus size={15} /> Add a customer for this number
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </section>

                        <section className="order-section">
                            <div className="section-heading">
                                <div className="section-icon"><Glasses size={18} /></div>
                                <div><h2>Spectacle pairs</h2><p>Choose the customer, prescription, frame and/or lens for each pair.</p></div>
                                {isDraft && <button className="section-add-btn" onClick={addPair}><Plus size={16} /> Add pair</button>}
                            </div>
                            {activeOrder.pairs.length === 0 ? (
                                <div className="empty-order"><Glasses size={27} /><strong>No pairs added</strong><span>Add one or more pairs for the customer or their family.</span>{isDraft && <button onClick={addPair}><Plus size={15} /> Add first pair</button>}</div>
                            ) : activeOrder.pairs.map((pair, index) => {
                                const frameSuggestionsFor = (
                                    field: FrameSuggestionField,
                                ) =>
                                    frameSuggestions?.pairId === pair.id &&
                                    frameSuggestions.field === field &&
                                    frameSuggestionTarget?.pairId === pair.id &&
                                    frameSuggestionTarget.field === field &&
                                    frameSuggestions.query === frameSuggestionTarget.query
                                        ? frameSuggestions.options
                                        : [];
                                const lensSuggestionsFor = (
                                    field: LensSuggestionField,
                                ) =>
                                    lensSuggestions?.pairId === pair.id &&
                                    lensSuggestions.field === field &&
                                    lensSuggestionTarget?.pairId === pair.id &&
                                    lensSuggestionTarget.field === field &&
                                    lensSuggestions.query === lensSuggestionTarget.query
                                        ? lensSuggestions.options
                                        : [];
                                const selectedPerson = activeOrder.familyMembers.find(
                                    (member) => member.customerId === pair.customerId,
                                );
                                const pairPrescriptions =
                                    selectedPerson?.prescriptions ?? [];
                                return (
                                    <article className="pair-card" key={pair.id}>
                                        <div className="pair-card-header">
                                            <div className="pair-heading"><span className="pair-number">{String(index + 1).padStart(2, "0")}</span><div><strong>Pair {index + 1}</strong><small>{selectedPerson?.customerName ?? "Select a family member"} · {pair.isRx ? "RX fabrication" : "Standard"}</small></div></div>
                                            <div className="pair-header-right"><span className="pair-total">{currency(getPairTotal(pair))}</span>{isDraft && <button className="remove-item-btn" onClick={() => updateActiveOrder({ pairs: activeOrder.pairs.filter((entry) => entry.id !== pair.id) })} title="Remove pair"><Trash2 size={16} /></button>}</div>
                                        </div>
                                        <div className="order-grid pair-assignment-grid">
                                            <div className="order-field">
                                                <label htmlFor={`pair-customer-${pair.id}`}>Customer / family member</label>
                                                <select
                                                    id={`pair-customer-${pair.id}`}
                                                    value={pair.customerId ?? ""}
                                                    disabled={!isDraft}
                                                    onChange={(event) => updatePair(pair.id, {
                                                        customerId: event.target.value ? Number(event.target.value) : null,
                                                        prescriptionId: null,
                                                    })}
                                                >
                                                    <option value="">Select a customer</option>
                                                    {people.map((person) => (
                                                        <option value={person.id} key={person.id}>{person.name}</option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div className="order-field">
                                                <label htmlFor={`pair-prescription-${pair.id}`}>Prescription</label>
                                                <select
                                                    id={`pair-prescription-${pair.id}`}
                                                    value={pair.prescriptionId ?? ""}
                                                    disabled={!isDraft || !selectedPerson}
                                                    onChange={(event) => updatePair(pair.id, {
                                                        prescriptionId: event.target.value ? Number(event.target.value) : null,
                                                    })}
                                                >
                                                    <option value="">No prescription selected</option>
                                                    {pairPrescriptions.map((prescription) => (
                                                        <option value={prescription.prescriptionId} key={prescription.prescriptionId}>
                                                            {prescriptionLabel(prescription)}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div className="order-field">
                                                <label htmlFor={`pair-delivery-${pair.id}`}>Estimated delivery</label>
                                                <div className="input-with-icon"><CalendarDays size={16} /><input id={`pair-delivery-${pair.id}`} type="datetime-local" value={dateTimeLocalValue(pair.deliveryDate)} disabled={!isDraft} onChange={(event) => updatePair(pair.id, { deliveryDate: event.target.value })} /></div>
                                            </div>
                                        </div>
                                        <div className="pair-products-grid">
                                            <section className={`product-panel frame-product-panel ${pair.frameEnabled ? "" : "product-panel-disabled"}`}>
                                                <label className="product-panel-heading">
                                                    <input
                                                        type="checkbox"
                                                        checked={pair.frameEnabled}
                                                        disabled={!isDraft || placingOrder}
                                                        onChange={(event) => updatePair(pair.id, { frameEnabled: event.target.checked })}
                                                    />
                                                    <span><strong>Frame</strong><small>Frame details and retail price</small></span>
                                                </label>
                                                <div className="product-fields">
                                                    <div className="order-field">
                                                        <label htmlFor={`frame-barcode-${pair.id}`}>Barcode</label>
                                                        <input
                                                            id={`frame-barcode-${pair.id}`}
                                                            value={pair.frame.barcode}
                                                            placeholder="Scan or enter barcode, then press Enter"
                                                            disabled={!isDraft || !pair.frameEnabled || placingOrder}
                                                            onChange={(event) => updatePair(pair.id, {
                                                                frame: {
                                                                    ...pair.frame,
                                                                    barcode: event.target.value,
                                                                    brand: "",
                                                                    frameType: "",
                                                                    modelNumber: "",
                                                                    series: "",
                                                                    colour: "",
                                                                    warranty: "",
                                                                    wholesalePrice: 0,
                                                                    retailPrice: 0,
                                                                },
                                                            })}
                                                            onFocus={() => setFrameEntryStep(pair.id, 0)}
                                                            onKeyDown={(event) => {
                                                                if (event.key === "Enter") {
                                                                    event.preventDefault();
                                                                    void lookupFrameByBarcode(pair, event.currentTarget.value);
                                                                }
                                                            }}
                                                        />
                                                    </div>
                                                    <CatalogAutocompleteField
                                                        id={`frame-brand-${pair.id}`}
                                                        label="Brand name"
                                                        placeholder="Type a brand"
                                                        value={pair.frame.brand}
                                                        disabled={!isDraft || !pair.frameEnabled || placingOrder}
                                                        suggestions={frameSuggestionsFor("brand")}
                                                        onFocus={() => setFrameSuggestionTarget({
                                                            pairId: pair.id,
                                                            field: "brand",
                                                            query: pair.frame.brand,
                                                        })}
                                                        onChange={(value) => {
                                                            updateFrameField(pair.id, "brand", value);
                                                            setFrameEntryStep(pair.id, 0);
                                                            setFrameSuggestionTarget({ pairId: pair.id, field: "brand", query: value });
                                                        }}
                                                        onSelect={(value) => {
                                                            updateFrameField(pair.id, "brand", value);
                                                            setFrameEntryStep(pair.id, 1);
                                                            setFrameSuggestionTarget(null);
                                                            focusProductField(`frame-type-${pair.id}`);
                                                        }}
                                                        onKeyDown={(event) => {
                                                            if (event.key !== "Enter" || !pair.frame.brand.trim()) return;
                                                            event.preventDefault();
                                                            const options = frameSuggestionsFor("brand");
                                                            const selected = options.find(
                                                                (option) => option.toLowerCase() === pair.frame.brand.trim().toLowerCase(),
                                                            ) ?? options[0] ?? pair.frame.brand.trim();
                                                            updateFrameField(pair.id, "brand", selected);
                                                            setFrameEntryStep(pair.id, 1);
                                                            setFrameSuggestionTarget(null);
                                                            focusProductField(`frame-type-${pair.id}`);
                                                        }}
                                                    />
                                                    <CatalogAutocompleteField
                                                        id={`frame-type-${pair.id}`}
                                                        label="Frame type"
                                                        placeholder="Type a frame type"
                                                        value={pair.frame.frameType}
                                                        disabled={!isDraft || !pair.frameEnabled || placingOrder || frameEntryStep(pair) < 1}
                                                        suggestions={frameSuggestionsFor("frameType")}
                                                        onFocus={() => setFrameSuggestionTarget({
                                                            pairId: pair.id,
                                                            field: "frameType",
                                                            query: pair.frame.frameType,
                                                        })}
                                                        onChange={(value) => {
                                                            updateFrameField(pair.id, "frameType", value);
                                                            setFrameEntryStep(pair.id, 1);
                                                            setFrameSuggestionTarget({ pairId: pair.id, field: "frameType", query: value });
                                                        }}
                                                        onSelect={(value) => {
                                                            updateFrameField(pair.id, "frameType", value);
                                                            setFrameEntryStep(pair.id, 2);
                                                            setFrameSuggestionTarget(null);
                                                            focusProductField(`frame-model-${pair.id}`);
                                                        }}
                                                        onKeyDown={(event) => {
                                                            if (event.key !== "Enter" || !pair.frame.frameType.trim()) return;
                                                            event.preventDefault();
                                                            const options = frameSuggestionsFor("frameType");
                                                            const selected = options.find(
                                                                (option) => option.toLowerCase() === pair.frame.frameType.trim().toLowerCase(),
                                                            ) ?? options[0] ?? pair.frame.frameType.trim();
                                                            updateFrameField(pair.id, "frameType", selected);
                                                            setFrameEntryStep(pair.id, 2);
                                                            setFrameSuggestionTarget(null);
                                                            focusProductField(`frame-model-${pair.id}`);
                                                        }}
                                                    />
                                                    <CatalogAutocompleteField
                                                        id={`frame-model-${pair.id}`}
                                                        label="Model number"
                                                        placeholder="Type a model number"
                                                        value={pair.frame.modelNumber}
                                                        disabled={!isDraft || !pair.frameEnabled || placingOrder || frameEntryStep(pair) < 2}
                                                        suggestions={frameSuggestionsFor("modelNumber")}
                                                        onFocus={() => setFrameSuggestionTarget({
                                                            pairId: pair.id,
                                                            field: "modelNumber",
                                                            query: pair.frame.modelNumber,
                                                        })}
                                                        onChange={(value) => {
                                                            updateFrameField(pair.id, "modelNumber", value);
                                                            setFrameEntryStep(pair.id, 2);
                                                            setFrameSuggestionTarget({ pairId: pair.id, field: "modelNumber", query: value });
                                                        }}
                                                        onSelect={(value) => {
                                                            updateFrameField(pair.id, "modelNumber", value);
                                                            setFrameEntryStep(pair.id, 3);
                                                            setFrameSuggestionTarget(null);
                                                            focusProductField(`frame-series-${pair.id}`);
                                                        }}
                                                        onKeyDown={(event) => {
                                                            if (event.key !== "Enter" || !pair.frame.modelNumber.trim()) return;
                                                            event.preventDefault();
                                                            const options = frameSuggestionsFor("modelNumber");
                                                            const selected = options.find(
                                                                (option) => option.toLowerCase() === pair.frame.modelNumber.trim().toLowerCase(),
                                                            ) ?? options[0] ?? pair.frame.modelNumber.trim();
                                                            updateFrameField(pair.id, "modelNumber", selected);
                                                            setFrameEntryStep(pair.id, 3);
                                                            setFrameSuggestionTarget(null);
                                                            focusProductField(`frame-series-${pair.id}`);
                                                        }}
                                                    />
                                                    <CatalogAutocompleteField
                                                        id={`frame-series-${pair.id}`}
                                                        label="Series"
                                                        placeholder="Type a series"
                                                        value={pair.frame.series}
                                                        disabled={!isDraft || !pair.frameEnabled || placingOrder || frameEntryStep(pair) < 3}
                                                        suggestions={frameSuggestionsFor("series")}
                                                        onFocus={() => setFrameSuggestionTarget({
                                                            pairId: pair.id,
                                                            field: "series",
                                                            query: pair.frame.series,
                                                        })}
                                                        onChange={(value) => {
                                                            updateFrameField(pair.id, "series", value);
                                                            setFrameEntryStep(pair.id, 3);
                                                            setFrameSuggestionTarget({ pairId: pair.id, field: "series", query: value });
                                                        }}
                                                        onSelect={(value) => {
                                                            updateFrameField(pair.id, "series", value);
                                                            setFrameEntryStep(pair.id, 4);
                                                            setFrameSuggestionTarget(null);
                                                            focusProductField(`frame-colour-${pair.id}`);
                                                        }}
                                                        onKeyDown={(event) => {
                                                            if (event.key !== "Enter" || !pair.frame.series.trim()) return;
                                                            event.preventDefault();
                                                            const options = frameSuggestionsFor("series");
                                                            const selected = options.find(
                                                                (option) => option.toLowerCase() === pair.frame.series.trim().toLowerCase(),
                                                            ) ?? options[0] ?? pair.frame.series.trim();
                                                            updateFrameField(pair.id, "series", selected);
                                                            setFrameEntryStep(pair.id, 4);
                                                            setFrameSuggestionTarget(null);
                                                            focusProductField(`frame-colour-${pair.id}`);
                                                        }}
                                                    />
                                                    <div className="order-field"><label htmlFor={`frame-colour-${pair.id}`}>Colour</label><input id={`frame-colour-${pair.id}`} value={pair.frame.colour} placeholder="Colour" disabled={!isDraft || !pair.frameEnabled || placingOrder} onChange={(event) => updatePair(pair.id, { frame: { ...pair.frame, colour: event.target.value } })} /></div>
                                                    <div className="order-field"><label>Warranty</label><input value={pair.frame.warranty} placeholder="e.g. 1 year" disabled={!isDraft || !pair.frameEnabled || placingOrder} onChange={(event) => updatePair(pair.id, { frame: { ...pair.frame, warranty: event.target.value } })} /></div>
                                                    <ProtectedPriceInput
                                                        label="Wholesale price (₹)"
                                                        value={pair.frame.wholesalePrice}
                                                        disabled={!isDraft || !pair.frameEnabled || placingOrder}
                                                        onChange={(wholesalePrice) =>
                                                            updatePair(pair.id, {
                                                                frame: {
                                                                    ...pair.frame,
                                                                    wholesalePrice,
                                                                },
                                                            })
                                                        }
                                                    />
                                                    <div className="order-field"><label>Retail price (₹)</label><input className="retail-price-input" type="number" min="0" value={pair.frame.retailPrice} disabled={!isDraft || !pair.frameEnabled || placingOrder} onChange={(event) => updatePair(pair.id, { frame: { ...pair.frame, retailPrice: Math.max(0, Number(event.target.value)) } })} /></div>
                                                </div>
                                            </section>
                                            <section className={`product-panel lens-product-panel ${pair.lensEnabled ? "" : "product-panel-disabled"}`}>
                                                <label className="product-panel-heading">
                                                    <input
                                                        type="checkbox"
                                                        checked={pair.lensEnabled}
                                                        disabled={!isDraft}
                                                        onChange={(event) => updatePair(pair.id, { lensEnabled: event.target.checked })}
                                                    />
                                                    <span><strong>Lens</strong><small>Prescription lenses and contact lenses</small></span>
                                                </label>
                                                <div className="product-fields">
                                                    <div className="order-field">
                                                        <label htmlFor={`lens-barcode-${pair.id}`}>Barcode</label>
                                                        <input
                                                            id={`lens-barcode-${pair.id}`}
                                                            value={pair.lens.barcode}
                                                            placeholder="Scan or enter barcode, then press Enter"
                                                            disabled={!isDraft || !pair.lensEnabled || placingOrder}
                                                            onChange={(event) => {
                                                                updatePair(pair.id, {
                                                                    lens: {
                                                                        ...pair.lens,
                                                                        barcode: event.target.value,
                                                                        brand: "",
                                                                        variant: "",
                                                                        material: "",
                                                                        index: "",
                                                                        coating: "",
                                                                        type: "",
                                                                        wholesalePrice: 0,
                                                                        retailPrice: 0,
                                                                    },
                                                                });
                                                                setLensSuggestions(null);
                                                                setLensSuggestionTarget(null);
                                                                setLensEntryStep(pair.id, 0);
                                                            }}
                                                            onFocus={() => setLensEntryStep(pair.id, 0)}
                                                            onKeyDown={(event) => {
                                                                if (event.key === "Enter") {
                                                                    event.preventDefault();
                                                                    void lookupLensByBarcode(pair, event.currentTarget.value);
                                                                }
                                                            }}
                                                        />
                                                    </div>
                                                    <CatalogAutocompleteField
                                                        id={`lens-brand-${pair.id}`}
                                                        label="Brand"
                                                        placeholder="Type a brand"
                                                        value={pair.lens.brand}
                                                        disabled={!isDraft || !pair.lensEnabled || placingOrder}
                                                        suggestions={lensSuggestionsFor("brand")}
                                                        onFocus={() => setLensSuggestionTarget({
                                                            pairId: pair.id,
                                                            field: "brand",
                                                            query: pair.lens.brand,
                                                        })}
                                                        onChange={(value) => {
                                                            updateLensField(pair.id, "brand", value);
                                                            setLensEntryStep(pair.id, 0);
                                                            setLensSuggestionTarget({ pairId: pair.id, field: "brand", query: value });
                                                        }}
                                                        onSelect={(value) => {
                                                            updateLensField(pair.id, "brand", value);
                                                            setLensEntryStep(pair.id, 1);
                                                            setLensSuggestionTarget(null);
                                                            focusProductField(`lens-variant-${pair.id}`);
                                                        }}
                                                        onKeyDown={(event) => {
                                                            if (event.key !== "Enter" || !pair.lens.brand.trim()) return;
                                                            event.preventDefault();
                                                            const options = lensSuggestionsFor("brand");
                                                            const selected = options.find(
                                                                (option) => option.toLowerCase() === pair.lens.brand.trim().toLowerCase(),
                                                            ) ?? options[0] ?? pair.lens.brand.trim();
                                                            updateLensField(pair.id, "brand", selected);
                                                            setLensEntryStep(pair.id, 1);
                                                            setLensSuggestionTarget(null);
                                                            focusProductField(`lens-variant-${pair.id}`);
                                                        }}
                                                    />
                                                    <CatalogAutocompleteField
                                                        id={`lens-variant-${pair.id}`}
                                                        label="Variant"
                                                        placeholder="Type a variant"
                                                        value={pair.lens.variant}
                                                        disabled={!isDraft || !pair.lensEnabled || placingOrder || lensEntryStep(pair) < 1}
                                                        suggestions={lensSuggestionsFor("variant")}
                                                        onFocus={() => setLensSuggestionTarget({
                                                            pairId: pair.id,
                                                            field: "variant",
                                                            query: pair.lens.variant,
                                                        })}
                                                        onChange={(value) => {
                                                            updateLensField(pair.id, "variant", value);
                                                            setLensEntryStep(pair.id, 1);
                                                            setLensSuggestionTarget({ pairId: pair.id, field: "variant", query: value });
                                                        }}
                                                        onSelect={(value) => {
                                                            updateLensField(pair.id, "variant", value);
                                                            setLensEntryStep(pair.id, 2);
                                                            setLensSuggestionTarget(null);
                                                            focusProductField(`lens-material-${pair.id}`);
                                                        }}
                                                        onKeyDown={(event) => {
                                                            if (event.key !== "Enter" || !pair.lens.variant.trim()) return;
                                                            event.preventDefault();
                                                            const options = lensSuggestionsFor("variant");
                                                            const selected = options.find(
                                                                (option) => option.toLowerCase() === pair.lens.variant.trim().toLowerCase(),
                                                            ) ?? options[0] ?? pair.lens.variant.trim();
                                                            updateLensField(pair.id, "variant", selected);
                                                            setLensEntryStep(pair.id, 2);
                                                            setLensSuggestionTarget(null);
                                                            focusProductField(`lens-material-${pair.id}`);
                                                        }}
                                                    />
                                                    <CatalogAutocompleteField
                                                        id={`lens-material-${pair.id}`}
                                                        label="Material"
                                                        placeholder="Type a material"
                                                        value={pair.lens.material}
                                                        disabled={!isDraft || !pair.lensEnabled || placingOrder || lensEntryStep(pair) < 2}
                                                        suggestions={lensSuggestionsFor("material")}
                                                        onFocus={() => setLensSuggestionTarget({
                                                            pairId: pair.id,
                                                            field: "material",
                                                            query: pair.lens.material,
                                                        })}
                                                        onChange={(value) => {
                                                            updateLensField(pair.id, "material", value);
                                                            setLensEntryStep(pair.id, 2);
                                                            setLensSuggestionTarget({ pairId: pair.id, field: "material", query: value });
                                                        }}
                                                        onSelect={(value) => {
                                                            updateLensField(pair.id, "material", value);
                                                            setLensEntryStep(pair.id, 3);
                                                            setLensSuggestionTarget(null);
                                                            focusProductField(`lens-index-${pair.id}`);
                                                        }}
                                                        onKeyDown={(event) => {
                                                            if (event.key !== "Enter" || !pair.lens.material.trim()) return;
                                                            event.preventDefault();
                                                            const options = lensSuggestionsFor("material");
                                                            const selected = options.find(
                                                                (option) => option.toLowerCase() === pair.lens.material.trim().toLowerCase(),
                                                            ) ?? options[0] ?? pair.lens.material.trim();
                                                            updateLensField(pair.id, "material", selected);
                                                            setLensEntryStep(pair.id, 3);
                                                            setLensSuggestionTarget(null);
                                                            focusProductField(`lens-index-${pair.id}`);
                                                        }}
                                                    />
                                                    <CatalogAutocompleteField
                                                        id={`lens-index-${pair.id}`}
                                                        label="Index"
                                                        placeholder="e.g. 1.56"
                                                        value={pair.lens.index}
                                                        disabled={!isDraft || !pair.lensEnabled || placingOrder || lensEntryStep(pair) < 3}
                                                        suggestions={lensSuggestionsFor("index")}
                                                        onFocus={() => setLensSuggestionTarget({
                                                            pairId: pair.id,
                                                            field: "index",
                                                            query: pair.lens.index,
                                                        })}
                                                        onChange={(value) => {
                                                            updateLensField(pair.id, "index", value);
                                                            setLensEntryStep(pair.id, 3);
                                                            setLensSuggestionTarget({ pairId: pair.id, field: "index", query: value });
                                                        }}
                                                        onSelect={(value) => {
                                                            updateLensField(pair.id, "index", value);
                                                            setLensEntryStep(pair.id, 4);
                                                            setLensSuggestionTarget(null);
                                                            focusProductField(`lens-coating-${pair.id}`);
                                                        }}
                                                        onKeyDown={(event) => {
                                                            if (event.key !== "Enter" || !pair.lens.index.trim()) return;
                                                            event.preventDefault();
                                                            const options = lensSuggestionsFor("index");
                                                            const selected = options.find(
                                                                (option) => option.toLowerCase() === pair.lens.index.trim().toLowerCase(),
                                                            ) ?? options[0] ?? pair.lens.index.trim();
                                                            updateLensField(pair.id, "index", selected);
                                                            setLensEntryStep(pair.id, 4);
                                                            setLensSuggestionTarget(null);
                                                            focusProductField(`lens-coating-${pair.id}`);
                                                        }}
                                                    />
                                                    <CatalogAutocompleteField
                                                        id={`lens-coating-${pair.id}`}
                                                        label="Coating (optional)"
                                                        placeholder="Type a coating"
                                                        value={pair.lens.coating}
                                                        disabled={!isDraft || !pair.lensEnabled || placingOrder || lensEntryStep(pair) < 4}
                                                        suggestions={lensSuggestionsFor("coating")}
                                                        onFocus={() => setLensSuggestionTarget({
                                                            pairId: pair.id,
                                                            field: "coating",
                                                            query: pair.lens.coating,
                                                        })}
                                                        onChange={(value) => {
                                                            updateLensField(pair.id, "coating", value);
                                                            setLensEntryStep(pair.id, 4);
                                                            setLensSuggestionTarget({ pairId: pair.id, field: "coating", query: value });
                                                        }}
                                                        onSelect={(value) => {
                                                            updateLensField(pair.id, "coating", value);
                                                            setLensEntryStep(pair.id, 5);
                                                            setLensSuggestionTarget(null);
                                                            focusProductField(`lens-type-${pair.id}`);
                                                        }}
                                                        onKeyDown={(event) => {
                                                            if (event.key !== "Enter") return;
                                                            event.preventDefault();
                                                            const options = lensSuggestionsFor("coating");
                                                            const selected = options.find(
                                                                (option) => option.toLowerCase() === pair.lens.coating.trim().toLowerCase(),
                                                            ) ?? options[0] ?? pair.lens.coating.trim();
                                                            updateLensField(pair.id, "coating", selected);
                                                            setLensEntryStep(pair.id, 5);
                                                            setLensSuggestionTarget(null);
                                                            focusProductField(`lens-type-${pair.id}`);
                                                        }}
                                                    />
                                                    <CatalogAutocompleteField
                                                        id={`lens-type-${pair.id}`}
                                                        label="Lens type"
                                                        placeholder="Type a lens type"
                                                        value={pair.lens.type}
                                                        disabled={!isDraft || !pair.lensEnabled || placingOrder || lensEntryStep(pair) < 5}
                                                        suggestions={lensSuggestionsFor("type")}
                                                        onFocus={() => setLensSuggestionTarget({
                                                            pairId: pair.id,
                                                            field: "type",
                                                            query: pair.lens.type,
                                                        })}
                                                        onChange={(value) => {
                                                            updateLensField(pair.id, "type", value);
                                                            setLensEntryStep(pair.id, 5);
                                                            setLensSuggestionTarget({ pairId: pair.id, field: "type", query: value });
                                                        }}
                                                        onSelect={(value) => {
                                                            updateLensField(pair.id, "type", value);
                                                            setLensEntryStep(pair.id, 6);
                                                            setLensSuggestionTarget(null);
                                                        }}
                                                        onKeyDown={(event) => {
                                                            if (event.key !== "Enter" || !pair.lens.type.trim()) return;
                                                            event.preventDefault();
                                                            const options = lensSuggestionsFor("type");
                                                            const selected = options.find(
                                                                (option) => option.toLowerCase() === pair.lens.type.trim().toLowerCase(),
                                                            ) ?? options[0] ?? pair.lens.type.trim();
                                                            updateLensField(pair.id, "type", selected);
                                                            setLensEntryStep(pair.id, 6);
                                                            setLensSuggestionTarget(null);
                                                        }}
                                                    />
                                                    {pair.lens.type === "CONTACT_LENS" && <div className="order-field"><label>Contact lens power</label><input value={pair.lens.power} placeholder="e.g. -2.50" disabled={!isDraft || !pair.lensEnabled} onChange={(event) => updatePair(pair.id, { lens: { ...pair.lens, power: event.target.value } })} /></div>}
                                                    <label className="tint-option"><input type="checkbox" checked={pair.lens.tinted} disabled={!isDraft || !pair.lensEnabled} onChange={(event) => updatePair(pair.id, { lens: { ...pair.lens, tinted: event.target.checked } })} /><span>Tinted</span></label>
                                                    {pair.lens.tinted && <div className="order-field"><label>Tint details</label><input value={pair.lens.tintDetails} placeholder="Tint colour / details" disabled={!isDraft || !pair.lensEnabled} onChange={(event) => updatePair(pair.id, { lens: { ...pair.lens, tintDetails: event.target.value } })} /></div>}
                                                    <div className="order-field"><label>Quantity</label>{pair.lens.type === "CONTACT_LENS" ? <input type="number" min="1" value={pair.lens.quantity} disabled={!isDraft || !pair.lensEnabled} onChange={(event) => updatePair(pair.id, { lens: { ...pair.lens, quantity: Math.max(1, Number(event.target.value)) } })} /> : <select value={pair.lens.quantity} disabled={!isDraft || !pair.lensEnabled} onChange={(event) => updatePair(pair.id, { lens: { ...pair.lens, quantity: Number(event.target.value) } })}><option value={1}>Single lens</option><option value={2}>Pair (2 lenses)</option></select>}</div>
                                                    <ProtectedPriceInput
                                                        label="Wholesale price per lens (₹)"
                                                        value={pair.lens.wholesalePrice}
                                                        disabled={!isDraft || !pair.lensEnabled}
                                                        onChange={(wholesalePrice) =>
                                                            updatePair(pair.id, {
                                                                lens: {
                                                                    ...pair.lens,
                                                                    wholesalePrice,
                                                                },
                                                            })
                                                        }
                                                    />
                                                    <div className="order-field"><label>Retail price per lens (₹)</label><input className="retail-price-input" type="number" min="0" value={pair.lens.retailPrice} disabled={!isDraft || !pair.lensEnabled} onChange={(event) => updatePair(pair.id, { lens: { ...pair.lens, retailPrice: Math.max(0, Number(event.target.value)) } })} /></div>
                                                    <div className="order-field"><label>Additional charges (₹)</label><input type="number" min="0" value={pair.lens.charges} disabled={!isDraft || !pair.lensEnabled} onChange={(event) => updatePair(pair.id, { lens: { ...pair.lens, charges: Math.max(0, Number(event.target.value)) } })} /></div>
                                                </div>
                                            </section>
                                        </div>
                                        <div className="pair-adjustments-grid">
                                            <div className="order-field"><label>Pair discount (₹)</label><input type="number" min="0" value={pair.discount} disabled={!isDraft} onChange={(event) => updatePair(pair.id, { discount: Math.max(0, Number(event.target.value)) })} /></div>
                                        </div>
                                        <label className={`rx-toggle ${pair.isRx ? "checked" : ""}`}>
                                            <input type="checkbox" checked={pair.isRx} disabled={!isDraft} onChange={(event) => updatePair(pair.id, { isRx: event.target.checked })} />
                                            <span className="rx-check">{pair.isRx && <Check size={13} />}</span>
                                            <span><strong>RX / special fabrication</strong><small>Flag this lens for manufacturing at the wholesaler.</small></span>
                                        </label>
                                    </article>
                                );
                            })}
                        </section>

                        <section className="order-section">
                            <div className="section-heading">
                                <div className="section-icon"><ShoppingBag size={18} /></div>
                                <div><h2>Other products &amp; services</h2><p>Enter product details; the current backend does not expose a catalog lookup API.</p></div>
                                {isDraft && <button className="section-add-btn" onClick={addItem}><Plus size={16} /> Add item</button>}
                            </div>
                            {activeOrder.items.length === 0 ? (
                                <div className="empty-inline">No additional products or services added.</div>
                            ) : activeOrder.items.map((item) => (
                                <div className="other-item-row" key={item.id}>
                                    <input aria-label="Product or service name" placeholder="Product or service name" value={item.name} disabled={!isDraft} onChange={(event) => updateItem(item.id, { name: event.target.value })} />
                                    <input aria-label="Quantity" type="number" min="1" value={item.quantity} disabled={!isDraft} onChange={(event) => updateItem(item.id, { quantity: Math.max(1, Number(event.target.value)) })} />
                                    <ProtectedPriceInput
                                        label="Wholesale price (₹)"
                                        value={item.wholesalePrice}
                                        disabled={!isDraft}
                                        onChange={(wholesalePrice) =>
                                            updateItem(item.id, { wholesalePrice })
                                        }
                                    />
                                    <input aria-label="Unit price" className="retail-price-input" type="number" min="0" placeholder="Unit price" value={item.price} disabled={!isDraft} onChange={(event) => updateItem(item.id, { price: Math.max(0, Number(event.target.value)) })} />
                                    <strong className="item-line-total">{currency(item.quantity * item.price)}</strong>
                                    {isDraft && <button className="remove-item-btn" onClick={() => updateActiveOrder({ items: activeOrder.items.filter((entry) => entry.id !== item.id) })} title="Remove item"><Trash2 size={16} /></button>}
                                </div>
                            ))}
                        </section>

                        <section className="order-section">
                            <div className="section-heading">
                                <div className="section-icon"><Receipt size={18} /></div>
                                <div><h2>Order summary &amp; advance</h2><p>Review pair-wise charges, tax, and split payments.</p></div>
                            </div>
                            <div className="summary-columns">
                                <div>
                                    <div className="summary-table">
                                        {activeOrder.pairs.map((pair, index) => (
                                            <div className="summary-detail-row" key={pair.id}><span>Pair {index + 1} · {people.find((person) => person.id === pair.customerId)?.name || activeOrder.customerName || "Customer"}</span><strong>{currency(getPairTotal(pair))}</strong></div>
                                        ))}
                                        {activeOrder.items.map((item) => <div className="summary-detail-row" key={item.id}><span>{getItemDisplayName(item)} × {item.quantity}</span><strong>{currency(item.price * item.quantity)}</strong></div>)}
                                        {activeOrder.pairs.length === 0 && activeOrder.items.length === 0 && <p className="muted-copy">Add products to see the order total.</p>}
                                    </div>
                                    <div className="order-summary">
                                        <div className="summary-line"><span>Frames</span><span>{currency(totals.frameTotal)}</span></div>
                                        <div className="summary-line"><span>Lenses</span><span>{currency(totals.lensTotal)}</span></div>
                                        <div className="summary-line"><span>Tint / pair extras</span><span>{currency(totals.extraTotal)}</span></div>
                                        <div className="summary-line"><span>Other products / services</span><span>{currency(totals.itemTotal)}</span></div>
                                        <div className="summary-line"><span>Subtotal (after pair discounts)</span><span>{currency(totals.subtotal)}</span></div>
                                        <div className="order-grid summary-inputs">
                                            <div className="order-field"><label>Order discount (₹)</label><input type="number" min="0" value={activeOrder.discount} disabled={!isDraft} onChange={(event) => updateActiveOrder({ discount: Math.max(0, Number(event.target.value)) })} /></div>
                                            <div className="order-field"><label>Tax (%)</label><input type="number" min="0" value={activeOrder.taxRate} disabled={!isDraft} onChange={(event) => updateActiveOrder({ taxRate: Math.max(0, Number(event.target.value)) })} /></div>
                                        </div>
                                        <div className="summary-line"><span>Order discount</span><span>− {currency(totals.orderDiscount)}</span></div>
                                        <div className="summary-line"><span>Tax</span><span>{currency(totals.tax)}</span></div>
                                        <div className="summary-line total-line"><span>Final order amount</span><strong>{currency(totals.total)}</strong></div>
                                        <div className="summary-line"><span>Advance paid ({activeOrder.payments.length} payment{activeOrder.payments.length === 1 ? "" : "s"})</span><span>{currency(totals.paid)}</span></div>
                                        <div className="summary-line balance-line"><span>Balance due</span><strong>{currency(totals.balance)}</strong></div>
                                    </div>
                                </div>
                                <div className="payment-panel">
                                    <div className="payment-panel-heading"><CreditCard size={18} /><div><strong>Advance payment</strong><span>Add multiple payments if needed.</span></div></div>
                                    {isDraft && (
                                        <>
                                            <div className="order-field"><label>Required advance (₹)</label><input type="number" min="0" value={activeOrder.requiredAdvance} onChange={(event) => updateActiveOrder({ requiredAdvance: Math.max(0, Number(event.target.value)) })} /><small>Order placement is blocked until recorded advances meet this amount.</small></div>
                                            <div className="payment-entry">
                                                <div className="order-field"><label>Payment amount (₹)</label><input type="number" min="0" placeholder="0.00" value={advanceAmount} onChange={(event) => setAdvanceAmount(event.target.value)} /></div>
                                                <div className="order-field"><label>Method</label><select value={advanceMethod} onChange={(event) => setAdvanceMethod(event.target.value as PaymentMethod)}>{PAYMENT_METHODS.map((method) => <option value={method.value} key={method.value}>{method.label}</option>)}</select></div>
                                                <button className="outline-action" onClick={() => {
                                                    if (addPayment(activeOrder, Number(advanceAmount), advanceMethod)) setAdvanceAmount("");
                                                }}><Plus size={15} /> Add payment</button>
                                            </div>
                                        </>
                                    )}
                                    {activeOrder.payments.length > 0 ? (
                                        <div className="payment-list">
                                            {activeOrder.payments.map((payment, index) => (
                                                <div className="payment-row" key={payment.id}><span><strong>Payment {index + 1}</strong><small>{PAYMENT_METHODS.find((method) => method.value === payment.method)?.label} · {new Date(payment.paidAt).toLocaleDateString("en-IN")}</small></span><strong>{currency(payment.amount)}</strong>{isDraft && <button className="icon-remove" aria-label="Remove payment" onClick={() => updateActiveOrder({ payments: activeOrder.payments.filter((entry) => entry.id !== payment.id) })}><X size={15} /></button>}</div>
                                            ))}
                                        </div>
                                    ) : <p className="muted-copy">No advance payment recorded.</p>}
                                    <div className="order-field notes-field"><label>Order notes</label><textarea rows={3} placeholder="Remarks for the workshop or store team" value={activeOrder.notes} disabled={!isDraft} onChange={(event) => updateActiveOrder({ notes: event.target.value })} /></div>
                                </div>
                            </div>
                        </section>

                        {isDraft ? (
                            <div className="order-actions">
                                <button className="save-draft-btn" onClick={() => setNotice("Draft saved in this browser.")}><FileText size={17} /> Save draft</button>
                                <button className="place-order-btn" onClick={() => void placeOrder()} disabled={placingOrder}>
                                    <Check size={17} /> {placingOrder ? "Saving frame details..." : "Place order & generate slip"}
                                </button>
                            </div>
                        ) : (
                            <PlacedOrderPanel
                                order={activeOrder}
                                totals={totals}
                                people={people}
                                onReady={() => markReady(activeOrder)}
                                onGenerateInvoice={() => generateInvoice(activeOrder)}
                                onPrintSlip={() => printOrderDocument("slip")}
                                onPrintInvoice={() => printOrderDocument("invoice")}
                            />
                        )}
                        <footer className="order-page-footer">Orders and payments are stored in this browser; customer, prescription, and frame catalog records use backend APIs.</footer>
                    </div>
                </>
            )}
        </main>
    );
}

function CatalogAutocompleteField({
    id,
    label,
    placeholder,
    value,
    disabled,
    suggestions,
    onFocus,
    onChange,
    onSelect,
    onKeyDown,
}: {
    id: string;
    label: string;
    placeholder: string;
    value: string;
    disabled: boolean;
    suggestions: string[];
    onFocus: () => void;
    onChange: (value: string) => void;
    onSelect: (value: string) => void;
    onKeyDown: React.KeyboardEventHandler<HTMLInputElement>;
}) {
    return (
        <div className="order-field frame-autocomplete">
            <label htmlFor={id}>{label}</label>
            <input
                id={id}
                value={value}
                placeholder={placeholder}
                disabled={disabled}
                autoComplete="off"
                aria-autocomplete="list"
                aria-expanded={suggestions.length > 0}
                onFocus={onFocus}
                onChange={(event) => onChange(event.target.value)}
                onKeyDown={onKeyDown}
            />
            {suggestions.length > 0 && !disabled && (
                <ul className="frame-suggestion-list" role="listbox">
                    {suggestions.map((option) => (
                        <li key={option}>
                            <button
                                type="button"
                                role="option"
                                aria-selected={option === value}
                                onMouseDown={(event) => event.preventDefault()}
                                onClick={() => onSelect(option)}
                            >
                                {option}
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

type Person = { id: number; name: string };
type Totals = ReturnType<typeof getOrderTotals>;

function PickupPanel({
    order,
    totals,
    paymentAmount,
    paymentMethod,
    onAmountChange,
    onMethodChange,
    onReady,
    onRecordPayment,
    onDeliver,
    onGenerateInvoice,
    onPrintInvoice,
}: {
    order: OrderRecord;
    totals: Totals;
    paymentAmount: string;
    paymentMethod: PaymentMethod;
    onAmountChange: (value: string) => void;
    onMethodChange: (value: PaymentMethod) => void;
    onReady: () => void;
    onRecordPayment: () => void;
    onDeliver: () => void;
    onGenerateInvoice: () => void;
    onPrintInvoice: () => void;
}) {
    return (
        <section className="order-section pickup-detail">
            <div className="pickup-detail-top">
                <div><span className="order-eyebrow">DELIVERY SLIP</span><h2>{order.deliverySlipId}</h2><p>Order {order.orderId} · {order.customerName} · {normalizeContactNumber(order.contactNumber, order.contactCountry)}</p></div>
                <span className={`status-pill ${order.status.toLowerCase()}`}>{statusLabel(order.status)}</span>
            </div>
            <div className="pickup-balance-card"><span>Amount due</span><strong>{currency(totals.balance)}</strong>{order.status === "READY_FOR_PICKUP" && totals.balance > 0 ? <small>Collect the remaining balance before completing delivery.</small> : <small>{order.status === "DELIVERED" ? "Order delivered." : "Pickup is available once the order is ready."}</small>}</div>
            <div className="pickup-receipt-lines">
                {order.pairs.map((pair, index) => <div className="summary-detail-row" key={pair.id}><span>Pair {index + 1}: {getPairDescription(pair)}</span><strong>{currency(getPairTotal(pair))}</strong></div>)}
                {order.items.map((item) => <div className="summary-detail-row" key={item.id}><span>{getItemDisplayName(item)} × {item.quantity}</span><strong>{currency(item.price * item.quantity)}</strong></div>)}
                <div className="summary-line"><span>Order total</span><strong>{currency(totals.total)}</strong></div>
                <div className="summary-line"><span>Payments received</span><strong>{currency(totals.paid)}</strong></div>
            </div>
            {order.status === "READY_FOR_PICKUP" && totals.balance > 0 && (
                <div className="pickup-payment">
                    <div className="order-field"><label>Collect payment (₹)</label><input type="number" min="0" placeholder={`Balance ${totals.balance.toFixed(2)}`} value={paymentAmount} onChange={(event) => onAmountChange(event.target.value)} /></div>
                    <div className="order-field"><label>Method</label><select value={paymentMethod} onChange={(event) => onMethodChange(event.target.value as PaymentMethod)}>{PAYMENT_METHODS.map((method) => <option value={method.value} key={method.value}>{method.label}</option>)}</select></div>
                    <button className="outline-action" onClick={onRecordPayment}><Plus size={15} /> Record payment</button>
                </div>
            )}
            <div className="pickup-actions">
                {order.status === "MAKING_IN_PROGRESS" && <button className="place-order-btn" onClick={onReady}><Check size={17} /> Mark ready for pickup</button>}
                {order.status === "READY_FOR_PICKUP" && <button className="place-order-btn" disabled={totals.balance > 0.001} onClick={onDeliver}><BadgeCheck size={17} /> Deliver to customer</button>}
                {order.status === "DELIVERED" && (
                    order.invoiceId
                        ? <><span className="invoice-generated"><Check size={16} /> Invoice {order.invoiceId} generated</span><button className="save-draft-btn" onClick={onPrintInvoice}><Printer size={16} /> Print invoice</button></>
                        : <button className="place-order-btn" disabled={totals.balance > 0.001} onClick={onGenerateInvoice}><Receipt size={17} /> Generate combined invoice</button>
                )}
            </div>
            {order.status === "DELIVERED" && order.invoiceId && (
                <InvoiceSummary order={order} totals={totals} />
            )}
        </section>
    );
}

function PlacedOrderPanel({
    order,
    totals,
    people,
    onReady,
    onGenerateInvoice,
    onPrintSlip,
    onPrintInvoice,
}: {
    order: OrderRecord;
    totals: Totals;
    people: Person[];
    onReady: () => void;
    onGenerateInvoice: () => void;
    onPrintSlip: () => void;
    onPrintInvoice: () => void;
}) {
    const deliveryDate = order.pairs
        .map((pair) => pair.deliveryDate)
        .filter(Boolean)
        .sort()
        .slice(-1)[0];
    return (
        <section className="order-section placed-order-panel">
            <div className="section-heading">
                <div className="section-icon"><BadgeCheck size={18} /></div>
                <div><h2>Order placed</h2><p>The order record and combined delivery slip are ready.</p></div>
                <span className={`status-pill ${order.status.toLowerCase()}`}>{statusLabel(order.status)}</span>
            </div>
            <div className="slip-card print-document print-slip">
                <div className="slip-card-header"><div><span className="order-eyebrow">BHARGAVA OPTICALS · DELIVERY SLIP</span><h3>{order.deliverySlipId}</h3></div><div className="slip-order-id"><small>Order ID</small><strong>{order.orderId}</strong></div></div>
                <div className="slip-customer-grid">
                    <div><small>Customer</small><strong>{order.customerName}</strong></div>
                    <div><small>Contact</small><strong>{normalizeContactNumber(order.contactNumber, order.contactCountry)}</strong></div>
                    <div><small>Order date</small><strong>{orderDateText(order)}</strong></div>
                    <div><small>Est. delivery</small><strong>{formatDate(deliveryDate)}</strong></div>
                </div>
                {order.pairs.length > 0 && <div className="slip-table-wrap"><table className="slip-table"><thead><tr><th>Family member / prescription</th><th>Frame</th><th>Lens / details</th><th>Delivery</th><th>Pair total</th></tr></thead><tbody>{order.pairs.map((pair, index) => <tr key={pair.id}><td><strong>{people.find((person) => person.id === pair.customerId)?.name ?? order.customerName}</strong><small>{prescriptionSummary(order, pair, index)} {pair.isRx ? "· RX" : ""}</small></td><td>{pair.frameEnabled ? getFrameLabel(pair.frame) : "—"}{pair.frameEnabled && pair.frame.colour && <small>{pair.frame.colour}</small>}</td><td>{pair.lensEnabled ? getLensLabel(pair.lens) : "—"}{pair.lensEnabled && pair.lens.power && <small>Power {pair.lens.power}</small>}{pair.lensEnabled && pair.lens.tintDetails && <small>Tint: {pair.lens.tintDetails}</small>}{pair.lensEnabled && pair.lens.coating && <small>Coating: {pair.lens.coating}</small>}</td><td>{formatDate(pair.deliveryDate)}</td><td>{currency(getPairTotal(pair))}</td></tr>)}</tbody></table></div>}
                {order.items.length > 0 && <div className="slip-extra-lines"><strong>Other products &amp; services</strong>{order.items.map((item) => <div className="summary-detail-row" key={item.id}><span>{getItemDisplayName(item)} × {item.quantity}</span><strong>{currency(item.quantity * item.price)}</strong></div>)}</div>}
                <div className="slip-totals"><div><span>Frame total</span><strong>{currency(totals.frameTotal)}</strong></div><div><span>Lens total</span><strong>{currency(totals.lensTotal)}</strong></div><div><span>Pair extras</span><strong>{currency(totals.extraTotal)}</strong></div><div><span>Order total</span><strong>{currency(totals.total)}</strong></div><div><span>Advance paid</span><strong>{currency(totals.paid)}</strong></div><div className="due"><span>Balance due</span><strong>{currency(totals.balance)}</strong></div></div>
                {order.notes && <p className="slip-notes"><strong>Remarks:</strong> {order.notes}</p>}
            </div>
            <div className="placed-order-actions">
                {order.status === "MAKING_IN_PROGRESS" && <button className="place-order-btn" onClick={onReady}><Check size={16} /> Mark ready for pickup</button>}
                {order.status === "READY_FOR_PICKUP" && <span className="muted-copy">Use Customer collect and enter the slip ID to complete delivery.</span>}
                {order.status === "DELIVERED" && (order.invoiceId ? <span className="invoice-generated"><Check size={16} /> Invoice {order.invoiceId} generated</span> : <button className="place-order-btn" disabled={totals.balance > 0.001} onClick={onGenerateInvoice}><Receipt size={17} /> Generate combined invoice</button>)}
                {order.status === "DELIVERED" && order.invoiceId && <InvoiceSummary order={order} totals={totals} />}
                <button className="save-draft-btn" onClick={onPrintSlip}><Printer size={16} /> Print delivery slip</button>
                {order.invoiceId && <button className="save-draft-btn" onClick={onPrintInvoice}><Printer size={16} /> Print invoice</button>}
            </div>
        </section>
    );
}

function orderDateText(order: OrderRecord) {
    return new Intl.DateTimeFormat("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
    }).format(new Date(order.createdAt));
}

function InvoiceSummary({ order, totals }: { order: OrderRecord; totals: Totals }) {
    return (
        <div className="invoice-summary print-document print-invoice">
            <div className="invoice-summary-heading"><Receipt size={18} /><div><strong>Combined invoice {order.invoiceId}</strong><span>Generated after delivery and full payment.</span></div></div>
            {order.pairs.map((pair, index) => (
                <div className="invoice-pair" key={pair.id}>
                    <strong>Pair {index + 1}</strong>
                    {pair.frameEnabled && <div className="summary-detail-row"><span>Frame · {getFrameLabel(pair.frame)}</span><strong>{currency(getPairFrameTotal(pair))}</strong></div>}
                    {pair.lensEnabled && <div className="summary-detail-row"><span>{getLensLabel(pair.lens)} × {pair.lens.quantity}</span><strong>{currency(getPairLensBaseTotal(pair))}</strong></div>}
                    {pair.lensEnabled && pair.lens.charges > 0 && <div className="summary-detail-row"><span>Lens tint / additional charges</span><strong>{currency(pair.lens.charges)}</strong></div>}
                    {getPairDiscount(pair) > 0 && <div className="summary-detail-row"><span>Pair discount</span><strong>− {currency(getPairDiscount(pair))}</strong></div>}
                </div>
            ))}
            {order.items.map((item) => <div className="summary-detail-row" key={item.id}><span>{getItemDisplayName(item)} × {item.quantity}</span><strong>{currency(item.price * item.quantity)}</strong></div>)}
            <div className="summary-detail-row"><span>Subtotal</span><strong>{currency(totals.grossSubtotal)}</strong></div>
            <div className="summary-detail-row"><span>Pair discounts</span><strong>− {currency(totals.pairDiscount)}</strong></div>
            <div className="summary-detail-row"><span>Order discount</span><strong>− {currency(totals.orderDiscount)}</strong></div>
            <div className="summary-detail-row"><span>Tax ({order.taxRate}%)</span><strong>{currency(totals.tax)}</strong></div>
            <div className="summary-line total-line"><span>Total paid</span><strong>{currency(totals.total)}</strong></div>
        </div>
    );
}
