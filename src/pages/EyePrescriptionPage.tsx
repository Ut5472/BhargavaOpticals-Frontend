
import {
    useEffect,
    useMemo,
    useRef,
    useState,
    type KeyboardEvent,
} from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
    ArrowLeft,
    Pencil,
    History,
    Save,
    Search,
    ShoppingCart,
    Trash2,
} from "lucide-react";
import { apiRequest } from "../services/api";
import "./EyePrescriptionPage.css";
import {
    getCountries,
    getCountryCallingCode,
    isValidPhoneNumber,
    parsePhoneNumberFromString,
    type CountryCode,
} from "libphonenumber-js";

type PrescriptionType = "SINGLE_VISION" | "ADDITION";

type EyePrescription = {
    sphDist: string;
    sphDistSign: "+" | "-";
    sphNear: string;
    cyl: string;
    cylSign: "+" | "-";
    axis: string;
    add: string;
    addSign: "+" | "-";
};

type PreviousPrescription = {
    prescriptionId: number;
    prescriptionType: PrescriptionType;
    testedAt: string;
    createdBy: string | null;
    rightEye: EyePrescription;
    leftEye: EyePrescription;
    pd: number | null;
    notes: string | null;
};

type CustomerPrescriptionRecord = {
    prescriptionId: number;
    prescriptionType: PrescriptionType;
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
    testingTime: string;
    createdBy: string | null;
};

type CustomerRecord = {
    customerId: number;
    customerName: string;
    createdBy: string | null;
    prescriptions: CustomerPrescriptionRecord[];
};

type CustomerHistoryResponse = {
    contactNumber: string;
    customers: CustomerRecord[];
};

type CustomerHistoryRequest = {
    contactNumber: string;
};

type SavePrescriptionResponse = {
    message: number;
};

type PrescriptionSnapshot = {
    prescriptionType: PrescriptionType;
    rightEye: EyePrescription;
    leftEye: EyePrescription;
    pd: string;
    notes: string;
};

const regionNames = new Intl.DisplayNames(["en"], {
    type: "region",
});

const COUNTRY_CODES = getCountries()
    .map((country) => ({
        country,
        name: regionNames.of(country) || country,
        code: `+${getCountryCallingCode(country)}`,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

const formatPower = (power: number | null) =>
    power === null ? "" : `${power > 0 ? "+" : ""}${power.toFixed(2)}`;
const getPowerSign = (power: number | null): "+" | "-" =>
    power !== null && power < 0 ? "-" : "+";

const parsePrescriptionTimestamp = (timestamp: string) => {
    const hasTimeZone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(timestamp);

    return Date.parse(
        hasTimeZone ? timestamp : `${timestamp}+05:30`
    );
};

const formatPrescriptionDate = (timestamp: string) =>
    new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
    }).format(new Date(parsePrescriptionTimestamp(timestamp))) + " IST";

const parsePower = (power: string) =>
    power === "" ? null : Number(power);

const powerOptions = (min: number, max: number) => {
    const values: string[] = [];

    for (let step = Math.round(min * 4); step <= Math.round(max * 4); step += 1) {
        const value = step / 4;
        values.push(value.toFixed(2));
    }

    return values;
};

const sphOptions = powerOptions(0, 20);
const cylOptions = powerOptions(0, 6);
const addOptions = powerOptions(0.75, 4);

const axisOptions = Array.from(
    { length: 37 },
    (_, i) => String(i * 5)
);

const emptyEye: EyePrescription = {
    sphDist: "",
    sphDistSign: "+",
    sphNear: "",
    cyl: "",
    cylSign: "+",
    axis: "",
    add: "",
    addSign: "+",
};

function isValidPower(value: string, min: number, max: number) {
    if (!value) return true;

    const power = Number(value);
    const quarterStep = power * 4;
    return (
        Number.isFinite(power) &&
        power >= min &&
        power <= max &&
        Math.abs(quarterStep - Math.round(quarterStep)) < 0.000001
    );
}

function isNonZeroCylinder(value: string) {
    return value !== "" && Number(value) !== 0;
}

function historicalMagnitude(value: string) {
    if (!value) return "";
    const power = Number(value);
    return Number.isFinite(power) ? Math.abs(power).toFixed(2) : "";
}

function historicalSign(value: string): "+" | "-" {
    return Number(value) < 0 ? "-" : "+";
}

type PowerEntryProps = {
    value: string;
    sign: "+" | "-";
    listId: string;
    label: string;
    allowSign: boolean;
    disabled: boolean;
    onChange: (value: string) => void;
    onSignChange: (sign: "+" | "-") => void;
    onKeyDown: (
        event: KeyboardEvent<HTMLInputElement | HTMLSelectElement>,
    ) => void;
};

function PowerEntry({
    value,
    sign,
    listId,
    label,
    allowSign,
    disabled,
    onChange,
    onSignChange,
    onKeyDown,
}: PowerEntryProps) {
    const [inputValue, setInputValue] = useState(value);

    const handleMagnitudeChange = (nextValue: string) => {
        const match = allowSign
            ? nextValue.match(/^([+-]?)(\d*\.?\d*)$/)
            : nextValue.match(/^(\d*\.?\d*)$/);
        if (!match) return;

        if (allowSign) {
            const typedSign = match[1];
            const magnitude = match[2];
            if (typedSign) {
                onSignChange(typedSign === "-" ? "-" : "+");
            }
            if (typedSign && magnitude === "") {
                setInputValue(typedSign);
                onChange("");
                return;
            }
            setInputValue(magnitude);
            onChange(magnitude);
            return;
        }

        setInputValue(nextValue);
        onChange(nextValue);
    };

    return (
        <div
            className={`power-entry-control ${
                allowSign ? "" : "power-entry-control-no-sign"
            }`}
        >
            {allowSign && (
                <select
                    className="power-sign-select prescription-entry"
                    data-entry-key={`${label}-sign`}
                    aria-label={`${label} sign`}
                    value={sign}
                    disabled={disabled}
                    onChange={(event) => {
                        const nextSign = event.target.value === "-" ? "-" : "+";
                        setInputValue(value);
                        onSignChange(nextSign);
                    }}
                    onKeyDown={onKeyDown}
                >
                    <option value="+">+</option>
                    <option value="-">-</option>
                </select>
            )}
            <input
                className="prescription-select prescription-entry"
                data-entry-key={label}
                type="text"
                inputMode="decimal"
                list={listId}
                maxLength={6}
                aria-label={`${label} magnitude`}
                placeholder="Select or type"
                value={inputValue}
                disabled={disabled}
                onChange={(event) =>
                    handleMagnitudeChange(event.target.value)
                }
                onKeyDown={onKeyDown}
            />
        </div>
    );
}

function parseSignedPower(value: string, sign: "+" | "-") {
    const power = parsePower(value);
    if (power === null) return null;
    return sign === "-" ? -Math.abs(power) : Math.abs(power);
}

function mapPrescriptionHistory(
    prescriptions: CustomerPrescriptionRecord[]
): PreviousPrescription[] {
    return prescriptions
        .map((prescription) => ({
            prescriptionId: prescription.prescriptionId,
            prescriptionType: prescription.prescriptionType,
            testedAt: prescription.testingTime,
            createdBy: prescription.createdBy,
            rightEye: {
                sphDist: formatPower(prescription.rightSphere),
                sphDistSign: getPowerSign(prescription.rightSphere),
                sphNear: "",
                cyl: formatPower(prescription.rightCylinder),
                cylSign: getPowerSign(prescription.rightCylinder),
                axis: prescription.rightAxis?.toString() ?? "",
                add: formatPower(prescription.rightAdd),
                addSign: getPowerSign(prescription.rightAdd),
            },
            leftEye: {
                sphDist: formatPower(prescription.leftSphere),
                sphDistSign: getPowerSign(prescription.leftSphere),
                sphNear: "",
                cyl: formatPower(prescription.leftCylinder),
                cylSign: getPowerSign(prescription.leftCylinder),
                axis: prescription.leftAxis?.toString() ?? "",
                add: formatPower(prescription.leftAdd),
                addSign: getPowerSign(prescription.leftAdd),
            },
            pd: prescription.pupillaryDistance,
            notes: prescription.notes,
        }))
        .sort(
            (first, second) =>
                parsePrescriptionTimestamp(second.testedAt) -
                parsePrescriptionTimestamp(first.testedAt)
        );
}

function EyePrescriptionPage() {
    const navigate = useNavigate();
    const location = useLocation();

    // Customer details received from the New Customer page.
    const registeredCustomer = location.state as {
        customerId: number;
        customerName: string;
        contactNumber: string;
    } | null;

    // Parse the registered customer's international phone number.
    const parsedContact = registeredCustomer
        ? parsePhoneNumberFromString(registeredCustomer.contactNumber)
        : undefined;

    const [selectedCountryCode, setSelectedCountryCode] =
        useState<CountryCode>(parsedContact?.country ?? "IN");

    const [contactNumber, setContactNumber] = useState(
        parsedContact?.nationalNumber ?? ""
    );

    const [customerName, setCustomerName] = useState(
        registeredCustomer?.customerName ?? ""
    );

    const [customerId, setCustomerId] = useState<number | null>(
        registeredCustomer?.customerId ?? null
    );

    const [customerResults, setCustomerResults] = useState<CustomerRecord[]>([]);
    const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);
    const [historyFetched, setHistoryFetched] = useState(false);

    const [prescriptionType, setPrescriptionType] =
        useState<PrescriptionType>("SINGLE_VISION");

    const [rightEye, setRightEye] = useState<EyePrescription>({ ...emptyEye });
    const [leftEye, setLeftEye] = useState<EyePrescription>({ ...emptyEye });

    const [pd, setPd] = useState("");
    const [notes, setNotes] = useState("");

    const [previousVisits, setPreviousVisits] =
        useState<PreviousPrescription[]>([]);

    const [showAllPreviousVisits, setShowAllPreviousVisits] =
        useState(false);

    const [historyLoading, setHistoryLoading] = useState(false);
    const [historyError, setHistoryError] = useState("");
    const [historyNotice, setHistoryNotice] = useState("");

    const [saving, setSaving] = useState(false);
    const [savedPrescriptionId, setSavedPrescriptionId] =
        useState<number | null>(null);
    const [savedPrescriptionSnapshot, setSavedPrescriptionSnapshot] =
        useState<PrescriptionSnapshot | null>(null);
    const [editingSavedPrescription, setEditingSavedPrescription] =
        useState(false);
    const [powerInputResetKey, setPowerInputResetKey] = useState(0);
    const [saveMessage, setSaveMessage] = useState("");
    const [saveError, setSaveError] = useState("");
    const currentPrescriptionSection = useRef<HTMLElement | null>(null);
    const currentPrescriptionLocked =
        savedPrescriptionId !== null && !editingSavedPrescription;

    const callingCode = `+${getCountryCallingCode(selectedCountryCode)}`;

    // E.164 format: +919876543210
    const combinedContactNumber =
        `${callingCode} ${contactNumber.trim()}`;

    const filteredCustomers = useMemo(() => {
        const search = customerName.trim().toLocaleLowerCase();

        if (!search) {
            return customerResults;
        }

        return customerResults.filter((customer) =>
            customer.customerName.toLocaleLowerCase().includes(search)
        );
    }, [customerName, customerResults]);

    const handleContactNumberChange = (value: string) => {
        setContactNumber(value.replace(/\D/g, "").slice(0, 15));
        setCustomerResults([]);
        setCustomerId(null);
        setCustomerName("");
        setPreviousVisits([]);
        setShowAllPreviousVisits(false);
        setHistoryFetched(false);
        setHistoryError("");
        setSavedPrescriptionId(null);
    };

    const handleCountryCodeChange = (value: CountryCode) => {
        setSelectedCountryCode(value);
        setContactNumber("");
        setCustomerResults([]);
        setCustomerId(null);
        setCustomerName("");
        setPreviousVisits([]);
        setShowAllPreviousVisits(false);
        setHistoryFetched(false);
        setHistoryError("");
        setSavedPrescriptionId(null);
    };

    const handleFetchHistory = async () => {
        const number = contactNumber.trim();

        if (!isValidPhoneNumber(number, selectedCountryCode)) {
            setHistoryError("Please enter a valid contact number.");
            return;
        }

        const request: CustomerHistoryRequest = {
            contactNumber: combinedContactNumber,
        };

        try {
            setHistoryLoading(true);
            setHistoryError("");
            setCustomerResults([]);
            setCustomerId(null);
            setCustomerName("");
            setPreviousVisits([]);
            setShowAllPreviousVisits(false);
            setHistoryFetched(false);
            setSavedPrescriptionId(null);

            const data = await apiRequest<CustomerHistoryResponse>(
                "/prescription/customer-history",
                {
                    method: "POST",
                    body: JSON.stringify(request),
                }
            );

            const customers = data.customers ?? [];

            setCustomerResults(customers);
            setHistoryFetched(true);

            // When coming from New Customer, select that exact customer.
            if (registeredCustomer) {
                const matchedCustomer = customers.find(
                    (customer) =>
                        customer.customerId === registeredCustomer.customerId
                );

                if (matchedCustomer) {
                    selectExistingCustomer(matchedCustomer);
                } else {
                    setCustomerName(registeredCustomer.customerName);
                    setCustomerId(null);
                    setHistoryError(
                        "Registered customer could not be found in customer history."
                    );
                }
            }
        } catch (error) {
            setHistoryError(
                error instanceof Error
                    ? error.message
                    : "Unable to fetch customer history."
            );
        } finally {
            setHistoryLoading(false);
        }
    };

    const selectExistingCustomer = (customer: CustomerRecord) => {
        setCustomerId(customer.customerId);
        setCustomerName(customer.customerName);

        setPreviousVisits(
            mapPrescriptionHistory(customer.prescriptions ?? [])
        );

        setShowAllPreviousVisits(false);
        setCustomerDropdownOpen(false);
        setSavedPrescriptionId(null);
        setSaveError("");
    };

    // Automatically fetch history when opened from New Customer.
    useEffect(() => {
        if (registeredCustomer) {
            const timer = window.setTimeout(() => {
                void handleFetchHistory();
            }, 0);

            return () => window.clearTimeout(timer);
        }
    }, []);

    const handleCustomerNameChange = (name: string) => {
        setCustomerName(name);
        setCustomerId(null);
        setPreviousVisits([]);
        setShowAllPreviousVisits(false);
        setCustomerDropdownOpen(true);
        setSavedPrescriptionId(null);
        setSaveError("");
    };

    const updateEye = (
        eye: "right" | "left",
        field: Exclude<
            keyof EyePrescription,
            "sphDistSign" | "cylSign" | "addSign"
        >,
        value: string
    ) => {
        const setter = eye === "right" ? setRightEye : setLeftEye;

        setter((previous) => {
            const next = { ...previous, [field]: value };
            if (field === "cyl" && (!value || Number(value) === 0)) {
                next.axis = "";
            }
            return next;
        });

        setSaveMessage("");
    };

    const updateEyeSign = (
        eye: "right" | "left",
        field: "sphDistSign" | "cylSign" | "addSign",
        sign: "+" | "-",
    ) => {
        const setter = eye === "right" ? setRightEye : setLeftEye;
        setter((previous) => ({ ...previous, [field]: sign }));
        setSaveMessage("");
    };

    const handlePrescriptionEnter = (
        event: KeyboardEvent<HTMLInputElement | HTMLSelectElement>,
    ) => {
        if (event.key !== "Enter") return;
        event.preventDefault();

        const fields = Array.from(
            document.querySelectorAll<
                HTMLInputElement | HTMLSelectElement
            >(".prescription-entry:not(:disabled)"),
        );
        const currentIndex = fields.indexOf(event.currentTarget);
        const currentEntryKey = event.currentTarget.dataset.entryKey;
        let nextIndex = currentIndex + 1;
        while (
            fields[nextIndex]?.dataset.entryKey === currentEntryKey
        ) {
            nextIndex += 1;
        }
        fields[nextIndex]?.focus();
    };

    const renderSelect = (
        value: string,
        options: string[],
        onChange: (value: string) => void,
        entryKey: string,
        placeholder = "Select",
        disabled = false,
    ) => (
        <select
            className="prescription-select prescription-entry"
            data-entry-key={entryKey}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={handlePrescriptionEnter}
            disabled={disabled}
        >
            <option value="">{placeholder}</option>

            {options.map((option) => (
                <option key={option} value={option}>
                    {option}
                </option>
            ))}
        </select>
    );

    const renderPowerInput = (
        value: string,
        sign: "+" | "-",
        listId: string,
        label: string,
        onChange: (value: string) => void,
        onSignChange: (sign: "+" | "-") => void,
        allowNegative = false,
        disabled = false,
    ) => (
        <PowerEntry
            key={`${label}-${powerInputResetKey}`}
            value={value}
            sign={sign}
            listId={listId}
            label={label}
            allowSign={allowNegative}
            disabled={disabled}
            onChange={onChange}
            onSignChange={onSignChange}
            onKeyDown={handlePrescriptionEnter}
        />
    );

    const handleSave = async () => {
        setSaveError("");
        setSaveMessage("");

        if (!historyFetched) {
            setSaveError(
                "Fetch customer history before saving the prescription."
            );
            return;
        }

        if (!customerName.trim()) {
            setSaveError(
                "Please select an existing customer or enter a new customer name."
            );
            return;
        }

        if (!isValidPhoneNumber(contactNumber, selectedCountryCode)) {
            setSaveError("Please enter a valid contact number.");
            return;
        }

        if (!rightEye.sphDist || !leftEye.sphDist) {
            setSaveError("Please enter SPH power for both eyes.");
            return;
        }

        if (
            !isValidPower(rightEye.sphDist, 0, 20) ||
            !isValidPower(leftEye.sphDist, 0, 20) ||
            !isValidPower(rightEye.cyl, 0, 6) ||
            !isValidPower(leftEye.cyl, 0, 6) ||
            (prescriptionType === "ADDITION" &&
                (!isValidPower(rightEye.add, 0.75, 4) ||
                    !isValidPower(leftEye.add, 0.75, 4)))
        ) {
            setSaveError(
                "Enter prescription powers within their allowed ranges in 0.25 steps.",
            );
            return;
        }

        if (
            (isNonZeroCylinder(rightEye.cyl) && !rightEye.axis) ||
            (isNonZeroCylinder(leftEye.cyl) && !leftEye.axis)
        ) {
            setSaveError(
                "Select an axis for each eye with non-zero CYL power.",
            );
            return;
        }

        if (
            prescriptionType === "ADDITION" &&
            (!rightEye.add || !leftEye.add)
        ) {
            setSaveError("Please enter addition power for both eyes.");
            return;
        }

        const payload = {
            // Important: associate the prescription with the exact customer.
            customerId,

            customerName: customerName.trim(),
            contactNumber: combinedContactNumber,
            prescriptionType,
            rightSphere: parseSignedPower(
                rightEye.sphDist,
                rightEye.sphDistSign,
            ),
            rightCylinder: parseSignedPower(rightEye.cyl, rightEye.cylSign),
            rightAxis: rightEye.axis ? Number(rightEye.axis) : null,
            rightAdd: parsePower(rightEye.add),
            leftSphere: parseSignedPower(leftEye.sphDist, leftEye.sphDistSign),
            leftCylinder: parseSignedPower(leftEye.cyl, leftEye.cylSign),
            leftAxis: leftEye.axis ? Number(leftEye.axis) : null,
            leftAdd: parsePower(leftEye.add),
            pupillaryDistance: pd ? Number(pd) : null,
            notes,
        };

        try {
            setSaving(true);

            if (savedPrescriptionId !== null) {
                await apiRequest<void>(
                    `/prescription/${savedPrescriptionId}`,
                    {
                        method: "PUT",
                        body: JSON.stringify(payload),
                    },
                );
                setPreviousVisits((visits) =>
                    visits.map((visit) =>
                        visit.prescriptionId !== savedPrescriptionId
                            ? visit
                            : {
                                  ...visit,
                                  prescriptionType,
                                  rightEye: {
                                      ...visit.rightEye,
                                      sphDist: formatPower(payload.rightSphere),
                                      cyl: formatPower(payload.rightCylinder),
                                      axis: payload.rightAxis?.toString() ?? "",
                                      add: formatPower(payload.rightAdd),
                                  },
                                  leftEye: {
                                      ...visit.leftEye,
                                      sphDist: formatPower(payload.leftSphere),
                                      cyl: formatPower(payload.leftCylinder),
                                      axis: payload.leftAxis?.toString() ?? "",
                                      add: formatPower(payload.leftAdd),
                                  },
                                  pd: payload.pupillaryDistance,
                                  notes,
                              },
                    ),
                );
                setSaveMessage("Prescription updated successfully.");
            } else {
                const result = await apiRequest<SavePrescriptionResponse>(
                    "/prescription/add-prescription",
                    {
                        method: "POST",
                        body: JSON.stringify(payload),
                    },
                );
                setSavedPrescriptionId(result.message);
                setSaveMessage("Prescription saved successfully.");
            }

            setSavedPrescriptionSnapshot({
                prescriptionType,
                rightEye: { ...rightEye },
                leftEye: { ...leftEye },
                pd,
                notes,
            });
            setEditingSavedPrescription(false);
        } catch (error) {
            setSaveError(
                error instanceof Error
                    ? error.message
                    : "Something went wrong."
            );
        } finally {
            setSaving(false);
        }
    };

    const handleEditSavedPrescription = () => {
        setEditingSavedPrescription(true);
        setSaveMessage("");
        setSaveError("");
    };

    const handleCancelPrescriptionEdit = () => {
        if (savedPrescriptionSnapshot) {
            setPrescriptionType(savedPrescriptionSnapshot.prescriptionType);
            setRightEye({ ...savedPrescriptionSnapshot.rightEye });
            setLeftEye({ ...savedPrescriptionSnapshot.leftEye });
            setPd(savedPrescriptionSnapshot.pd);
            setNotes(savedPrescriptionSnapshot.notes);
            setPowerInputResetKey((current) => current + 1);
        }
        setEditingSavedPrescription(false);
        setSaveMessage("");
        setSaveError("");
    };

    const handleDeletePrescription = async (prescriptionId: number) => {
        if (
            !window.confirm(
                "Delete this prescription? This action cannot be undone.",
            )
        ) {
            return;
        }

        setSaving(true);
        setSaveError("");
        setSaveMessage("");
        setHistoryError("");
        setHistoryNotice("");
        try {
            await apiRequest<void>(`/prescription/${prescriptionId}`, {
                method: "DELETE",
            });
            setPreviousVisits((visits) =>
                visits.filter(
                    (visit) => visit.prescriptionId !== prescriptionId,
                ),
            );
            if (prescriptionId === savedPrescriptionId) {
                setSavedPrescriptionId(null);
                setSavedPrescriptionSnapshot(null);
                setEditingSavedPrescription(false);
                setPrescriptionType("SINGLE_VISION");
                setRightEye({ ...emptyEye });
                setLeftEye({ ...emptyEye });
                setPd("");
                setNotes("");
                setPowerInputResetKey((current) => current + 1);
                setSaveMessage("Prescription deleted.");
            } else {
                setHistoryNotice("Prescription deleted.");
            }
        } catch (error) {
            const message =
                error instanceof Error
                    ? error.message
                    : "Unable to delete this prescription.";
            if (prescriptionId === savedPrescriptionId) {
                setSaveError(message);
            } else {
                setHistoryError(message);
            }
        } finally {
            setSaving(false);
        }
    };

    const handleEditVisit = (visit: PreviousPrescription) => {
        const hasUnsavedValues = Boolean(
            rightEye.sphDist ||
                rightEye.cyl ||
                leftEye.sphDist ||
                leftEye.cyl ||
                rightEye.add ||
                leftEye.add ||
                pd ||
                notes,
        );
        if (
            (editingSavedPrescription ||
                (savedPrescriptionId === null && hasUnsavedValues)) &&
            !window.confirm(
                "Replace the current prescription form with this previous visit?",
            )
        ) {
            return;
        }

        const nextRightEye: EyePrescription = {
            ...emptyEye,
            sphDist: historicalMagnitude(visit.rightEye.sphDist),
            sphDistSign: historicalSign(visit.rightEye.sphDist),
            cyl: historicalMagnitude(visit.rightEye.cyl),
            cylSign: historicalSign(visit.rightEye.cyl),
            axis: visit.rightEye.axis,
            add: historicalMagnitude(visit.rightEye.add),
            addSign: historicalSign(visit.rightEye.add),
        };
        const nextLeftEye: EyePrescription = {
            ...emptyEye,
            sphDist: historicalMagnitude(visit.leftEye.sphDist),
            sphDistSign: historicalSign(visit.leftEye.sphDist),
            cyl: historicalMagnitude(visit.leftEye.cyl),
            cylSign: historicalSign(visit.leftEye.cyl),
            axis: visit.leftEye.axis,
            add: historicalMagnitude(visit.leftEye.add),
            addSign: historicalSign(visit.leftEye.add),
        };
        const snapshot: PrescriptionSnapshot = {
            prescriptionType: visit.prescriptionType,
            rightEye: nextRightEye,
            leftEye: nextLeftEye,
            pd: visit.pd === null ? "" : String(visit.pd),
            notes: visit.notes ?? "",
        };

        setPrescriptionType(snapshot.prescriptionType);
        setRightEye({ ...snapshot.rightEye });
        setLeftEye({ ...snapshot.leftEye });
        setPd(snapshot.pd);
        setNotes(snapshot.notes);
        setSavedPrescriptionId(visit.prescriptionId);
        setSavedPrescriptionSnapshot(snapshot);
        setEditingSavedPrescription(true);
        setPowerInputResetKey((current) => current + 1);
        setSaveMessage("");
        setSaveError("");
        setHistoryNotice("");
        window.requestAnimationFrame(() =>
            currentPrescriptionSection.current?.scrollIntoView({
                behavior: "smooth",
                block: "start",
            }),
        );
    };

    const handleEditLatestVisit = () => {
        const latestVisit = previousVisits[0];
        if (latestVisit) handleEditVisit(latestVisit);
    };

    const handleDeleteLatestVisit = () => {
        const latestVisit = previousVisits[0];
        if (latestVisit) {
            void handleDeletePrescription(latestVisit.prescriptionId);
        }
    };

    // Display latest visit only, or all visits when requested.
    const visitsToDisplay = showAllPreviousVisits
        ? previousVisits
        : previousVisits.slice(0, 1);

    // Open order page for the selected prescription.
    const handleCreateOrder = (prescriptionId: number) => {
        navigate(`/orders/new?prescriptionId=${prescriptionId}`, {
            state: {
                customerId: customerId ?? undefined,
                customerName,
                contactNumber: combinedContactNumber,
            },
        });
    };

    return (
        <div className="prescription-page">
            <header className="prescription-header">
                <button
                    className="back-button"
                    onClick={() => navigate("/dashboard")}
                >
                    <ArrowLeft size={18} /> Dashboard
                </button>

                <h1>Eye Testing</h1>
                <p>Record customer eye examination and prescription.</p>
            </header>

            {/* CUSTOMER DETAILS */}
            <section className="prescription-card">
                <h2>Customer Details</h2>

                <div className="customer-fields">
                    <div className="form-group">
                        <label htmlFor="country-code">Country Code</label>

                        <select
                            id="country-code"
                            className="country-code-select"
                            value={selectedCountryCode}
                            disabled={!!registeredCustomer || savedPrescriptionId !== null}
                            onChange={(e) =>
                                handleCountryCodeChange(
                                    e.target.value as CountryCode
                                )
                            }
                        >
                            {COUNTRY_CODES.map((item) => (
                                <option
                                    key={item.country}
                                    value={item.country}
                                >
                                    {item.name} ({item.code})
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="form-group">
                        <label htmlFor="contact-number">Contact Number</label>

                        <input
                            id="contact-number"
                            type="tel"
                            inputMode="numeric"
                            maxLength={15}
                            value={contactNumber}
                            disabled={!!registeredCustomer || savedPrescriptionId !== null}
                            onChange={(event) =>
                                handleContactNumberChange(event.target.value)
                            }
                            placeholder="Enter contact number"
                        />
                    </div>

                    {!registeredCustomer && (
                        <div className="form-group">
                            <label>&nbsp;</label>

                            <button
                                type="button"
                                className="history-button"
                                onClick={handleFetchHistory}
                                disabled={historyLoading || savedPrescriptionId !== null}
                            >
                                <Search size={17} />
                                {historyLoading ? "Fetching..." : "Fetch History"}
                            </button>
                        </div>
                    )}
                </div>

                {historyLoading && (
                    <p className="info-message">
                        Fetching customer history...
                    </p>
                )}

                {historyFetched && customerResults.length > 0 && (
                    <p className="info-message">
                        Found {customerResults.length} customer record(s) for{" "}
                        <strong>{combinedContactNumber}</strong>. Select an
                        existing customer or enter a new family member's name.
                    </p>
                )}

                {historyFetched && customerResults.length === 0 && (
                    <p className="info-message">
                        No customer records found for this number. Enter the
                        new customer's name below.
                    </p>
                )}

                {historyError && (
                    <p className="error-message">{historyError}</p>
                )}

                <div className="form-group customer-name-group">
                    <label htmlFor="customer-name">Customer Name</label>

                    <div className="customer-name-combobox">
                        <input
                            id="customer-name"
                            type="text"
                            value={customerName}
                            disabled={
                                !historyFetched ||
                                !!registeredCustomer ||
                                savedPrescriptionId !== null
                            }
                            onChange={(event) =>
                                handleCustomerNameChange(event.target.value)
                            }
                            onFocus={() => {
                                if (
                                    historyFetched &&
                                    customerResults.length > 0
                                ) {
                                    setCustomerDropdownOpen(true);
                                }
                            }}
                            onBlur={() => {
                                window.setTimeout(
                                    () => setCustomerDropdownOpen(false),
                                    150
                                );
                            }}
                            placeholder={
                                historyFetched
                                    ? "Select an existing name or enter a new name"
                                    : "Fetch customer history first"
                            }
                            autoComplete="off"
                        />

                        {customerDropdownOpen &&
                            historyFetched &&
                            filteredCustomers.length > 0 && (
                                <div
                                    className="customer-suggestions"
                                    role="listbox"
                                >
                                    {filteredCustomers.map((customer) => (
                                        <button
                                            type="button"
                                            className="customer-suggestion"
                                            key={customer.customerId}
                                            onMouseDown={(event) =>
                                                event.preventDefault()
                                            }
                                            onClick={() =>
                                                selectExistingCustomer(customer)
                                            }
                                        >
                                            <span>
                                                {customer.customerName}
                                            </span>

                                            <small>
                                                {customer.prescriptions.length}{" "}
                                                previous visit(s)
                                            </small>
                                        </button>
                                    ))}
                                </div>
                            )}
                    </div>

                    {customerId !== null && (
                        <p className="info-message">
                            Existing customer selected (ID: {customerId}).
                        </p>
                    )}

                    {historyFetched &&
                        customerName.trim() &&
                        customerId === null && (
                            <p className="info-message">
                                New customer name. A separate customer record
                                will be created when the prescription is saved.
                            </p>
                        )}
                </div>
            </section>

            {/* CURRENT PRESCRIPTION */}
            <section
                className="prescription-card"
                ref={currentPrescriptionSection}
            >
                <h2>Current Eye Prescription</h2>

                <div className="prescription-type">
                    <label>Prescription Type</label>

                    <div className="type-options">
                        <button
                            className={
                                prescriptionType === "SINGLE_VISION"
                                    ? "type-button active"
                                    : "type-button"
                            }
                            onClick={() => {
                                setPrescriptionType("SINGLE_VISION");
                                setSaveMessage("");
                            }}
                            disabled={currentPrescriptionLocked}
                        >
                            Single Vision
                        </button>

                        <button
                            className={
                                prescriptionType === "ADDITION"
                                    ? "type-button active"
                                    : "type-button"
                            }
                            onClick={() => {
                                setPrescriptionType("ADDITION");
                                setSaveMessage("");
                            }}
                            disabled={currentPrescriptionLocked}
                        >
                            Addition
                        </button>
                    </div>
                </div>

                <div className="prescription-table-wrapper">
                    <table className="eye-prescription-table">
                        <thead>
                        <tr>
                            <th rowSpan={2}>Parameter</th>
                            <th colSpan={2}>Right Eye (OD)</th>
                            <th colSpan={2}>Left Eye (OS)</th>
                        </tr>
                        <tr>
                            <th>Power</th>
                            <th>Axis</th>
                            <th>Power</th>
                            <th>Axis</th>
                        </tr>
                        </thead>

                        <tbody>
                        <tr>
                            <th>SPH</th>
                            <td>
                                {renderPowerInput(
                                    rightEye.sphDist,
                                    rightEye.sphDistSign,
                                    "sphere-power-options",
                                    "Right eye sphere power",
                                    (value) =>
                                        updateEye("right", "sphDist", value),
                                    (sign) =>
                                        updateEyeSign(
                                            "right",
                                            "sphDistSign",
                                            sign,
                                        ),
                                    true,
                                    currentPrescriptionLocked,
                                )}
                            </td>
                            <td>—</td>
                            <td>
                                {renderPowerInput(
                                    leftEye.sphDist,
                                    leftEye.sphDistSign,
                                    "sphere-power-options",
                                    "Left eye sphere power",
                                    (value) =>
                                        updateEye("left", "sphDist", value),
                                    (sign) =>
                                        updateEyeSign(
                                            "left",
                                            "sphDistSign",
                                            sign,
                                        ),
                                    true,
                                    currentPrescriptionLocked,
                                )}
                            </td>
                            <td>—</td>
                        </tr>

                        <tr>
                            <th>CYL</th>
                            <td>
                                {renderPowerInput(
                                    rightEye.cyl,
                                    rightEye.cylSign,
                                    "cylinder-power-options",
                                    "Right eye cylinder power",
                                    (value) =>
                                        updateEye("right", "cyl", value),
                                    (sign) =>
                                        updateEyeSign(
                                            "right",
                                            "cylSign",
                                            sign,
                                        ),
                                    true,
                                    currentPrescriptionLocked,
                                )}
                            </td>
                            <td>
                                {renderSelect(
                                    rightEye.axis,
                                    axisOptions,
                                    (value) =>
                                        updateEye("right", "axis", value),
                                    "Right eye axis",
                                    "Axis",
                                    currentPrescriptionLocked ||
                                        !isNonZeroCylinder(rightEye.cyl),
                                )}
                            </td>
                            <td>
                                {renderPowerInput(
                                    leftEye.cyl,
                                    leftEye.cylSign,
                                    "cylinder-power-options",
                                    "Left eye cylinder power",
                                    (value) =>
                                        updateEye("left", "cyl", value),
                                    (sign) =>
                                        updateEyeSign(
                                            "left",
                                            "cylSign",
                                            sign,
                                        ),
                                    true,
                                    currentPrescriptionLocked,
                                )}
                            </td>
                            <td>
                                {renderSelect(
                                    leftEye.axis,
                                    axisOptions,
                                    (value) =>
                                        updateEye("left", "axis", value),
                                    "Left eye axis",
                                    "Axis",
                                    currentPrescriptionLocked ||
                                        !isNonZeroCylinder(leftEye.cyl),
                                )}
                            </td>
                        </tr>

                        <tr>
                            <th>ADD</th>
                            <td>
                                {prescriptionType === "ADDITION"
                                    ? renderPowerInput(
                                        rightEye.add,
                                        rightEye.addSign,
                                        "addition-power-options",
                                        "Right eye addition power",
                                        (value) =>
                                            updateEye("right", "add", value),
                                        (sign) =>
                                            updateEyeSign(
                                                "right",
                                                "addSign",
                                                sign,
                                            ),
                                        false,
                                        currentPrescriptionLocked,
                                    )
                                    : "—"}
                            </td>
                            <td>—</td>
                            <td>
                                {prescriptionType === "ADDITION"
                                    ? renderPowerInput(
                                        leftEye.add,
                                        leftEye.addSign,
                                        "addition-power-options",
                                        "Left eye addition power",
                                        (value) =>
                                            updateEye("left", "add", value),
                                        (sign) =>
                                            updateEyeSign(
                                                "left",
                                                "addSign",
                                                sign,
                                            ),
                                        false,
                                        currentPrescriptionLocked,
                                    )
                                    : "—"}
                            </td>
                            <td>—</td>
                        </tr>
                        </tbody>
                    </table>
                </div>

                <datalist id="sphere-power-options">
                    {sphOptions.map((option) => (
                        <option key={option} value={option} />
                    ))}
                </datalist>
                <datalist id="cylinder-power-options">
                    {cylOptions.map((option) => (
                        <option key={option} value={option} />
                    ))}
                </datalist>
                <datalist id="addition-power-options">
                    {addOptions.map((option) => (
                        <option key={option} value={option} />
                    ))}
                </datalist>

                <div className="customer-fields additional-fields">
                    <div className="form-group">
                        <label htmlFor="pd">PD (mm)</label>

                        <input
                            id="pd"
                            type="number"
                            className="prescription-entry"
                            min="0"
                            step="0.5"
                            value={pd}
                            disabled={currentPrescriptionLocked}
                            onChange={(event) => setPd(event.target.value)}
                            onKeyDown={handlePrescriptionEnter}
                            placeholder="Enter pupillary distance"
                        />
                    </div>

                    <div className="form-group">
                        <label htmlFor="prescription-notes">Notes</label>

                        <input
                            id="prescription-notes"
                            value={notes}
                            disabled={currentPrescriptionLocked}
                            onChange={(event) => setNotes(event.target.value)}
                            placeholder="Additional observations"
                        />
                    </div>
                </div>

                {saveError && (
                    <p className="error-message">{saveError}</p>
                )}

                <div className="save-section">
                    {(savedPrescriptionId === null ||
                        editingSavedPrescription) && (
                        <button
                            type="button"
                            className="save-button"
                            onClick={handleSave}
                            disabled={saving || !historyFetched}
                        >
                            <Save size={18} />
                            {saving
                                ? "Saving..."
                                : savedPrescriptionId === null
                                  ? "Save Prescription"
                                  : "Update Prescription"}
                        </button>
                    )}

                    {savedPrescriptionId !== null &&
                        !editingSavedPrescription && (
                            <div className="current-prescription-actions">
                                <span className="current-prescription-message">
                                    {saveMessage ||
                                        "Prescription saved successfully."}
                                </span>
                                <div className="current-prescription-buttons">
                                    <button
                                        type="button"
                                        className="prescription-edit-button"
                                        onClick={handleEditSavedPrescription}
                                    >
                                        <Pencil size={16} /> Edit Prescription
                                    </button>
                                    <button
                                        type="button"
                                        className="prescription-delete-button"
                                        onClick={() =>
                                            void handleDeletePrescription(
                                                savedPrescriptionId,
                                            )
                                        }
                                        disabled={saving}
                                    >
                                        <Trash2 size={16} /> Delete Prescription
                                    </button>
                                    <button
                                        type="button"
                                        className="order-button"
                                        onClick={() =>
                                            handleCreateOrder(savedPrescriptionId)
                                        }
                                    >
                                        <ShoppingCart size={17} />
                                        Create Order
                                    </button>
                                </div>
                            </div>
                        )}

                    {savedPrescriptionId !== null &&
                        editingSavedPrescription && (
                            <button
                                type="button"
                                className="prescription-cancel-edit-button"
                                onClick={handleCancelPrescriptionEdit}
                                disabled={saving}
                            >
                                Cancel Edit
                            </button>
                        )}

                    {savedPrescriptionId === null && (
                        <div className="current-prescription-actions">
                            <div className="current-prescription-buttons">
                                <button
                                    type="button"
                                    className="prescription-edit-button"
                                    onClick={handleEditLatestVisit}
                                    disabled={
                                        !historyFetched ||
                                        previousVisits.length === 0 ||
                                        saving
                                    }
                                >
                                    <Pencil size={16} /> Edit Latest Prescription
                                </button>
                                <button
                                    type="button"
                                    className="prescription-delete-button"
                                    onClick={handleDeleteLatestVisit}
                                    disabled={
                                        !historyFetched ||
                                        previousVisits.length === 0 ||
                                        saving
                                    }
                                >
                                    <Trash2 size={16} /> Delete Latest Prescription
                                </button>
                            </div>
                            <span className="current-prescription-message">
                                {historyFetched && previousVisits.length > 0
                                    ? "These actions apply to the latest saved visit."
                                    : "Fetch customer history to manage an existing prescription."}
                            </span>
                        </div>
                    )}

                    {savedPrescriptionId === null && saveMessage && (
                        <p className="prescription-saved-message">
                            {saveMessage}
                        </p>
                    )}
                </div>
            </section>

            {/* PREVIOUS PRESCRIPTION */}
            <section className="prescription-card">
                <div className="section-heading">
                    <div>
                        <h2>Previous Visit Prescription</h2>
                        <p>Latest saved eye-test record</p>
                    </div>

                    <button
                        className="history-button"
                        disabled={
                            customerId === null || previousVisits.length === 0
                        }
                        aria-expanded={showAllPreviousVisits}
                        aria-controls="previous-visit-list"
                        onClick={() =>
                            setShowAllPreviousVisits((showingAll) => !showingAll)
                        }
                    >
                        <History size={17} />

                        {showAllPreviousVisits
                            ? "Show Latest Visit"
                            : `View All Previous Visits (${previousVisits.length})`}
                    </button>
                </div>

                {visitsToDisplay.length > 0 ? (
                    <>
                        {historyNotice && (
                            <p className="prescription-saved-message">
                                {historyNotice}
                            </p>
                        )}

                        <div className="previous-customer-details">
                            <div>
                                <span>Customer Name</span>
                                <strong>{customerName || "—"}</strong>
                            </div>

                            <div>
                                <span>Contact Number</span>
                                <strong>{combinedContactNumber || "—"}</strong>
                            </div>

                            <div>
                                <span>Customer Created By</span>
                                <strong>
                                    {customerResults.find(
                                        (customer) =>
                                            customer.customerId === customerId
                                    )?.createdBy || "—"}
                                </strong>
                            </div>
                        </div>

                        <div
                            id="previous-visit-list"
                            className="previous-visit-list"
                        >
                            {visitsToDisplay.map((visit) => (
                                <article
                                    className="previous-visit"
                                    key={visit.prescriptionId}
                                >
                                    <div className="visit-heading">
                                        <div>
                                            <strong>
                                                {formatPrescriptionDate(
                                                    visit.testedAt
                                                )}
                                            </strong>

                                            <small className="visit-created-by">
                                                Created by: {visit.createdBy || "—"}
                                            </small>
                                        </div>

                                        <span>
                                            {visit.prescriptionType === "ADDITION"
                                                ? "Addition"
                                                : "Single Vision"}
                                        </span>
                                    </div>

                                    <div className="prescription-table-wrapper">
                                        <table className="eye-prescription-table">
                                            <thead>
                                            <tr>
                                                <th rowSpan={2}>Parameter</th>
                                                <th colSpan={2}>Right Eye (OD)</th>
                                                <th colSpan={2}>Left Eye (OS)</th>
                                            </tr>
                                            <tr>
                                                <th>Power</th>
                                                <th>Axis</th>
                                                <th>Power</th>
                                                <th>Axis</th>
                                            </tr>
                                            </thead>

                                            <tbody>
                                            <tr>
                                                <th>SPH</th>
                                                <td>{visit.rightEye.sphDist || "—"}</td>
                                                <td>—</td>
                                                <td>{visit.leftEye.sphDist || "—"}</td>
                                                <td>—</td>
                                            </tr>

                                            <tr>
                                                <th>CYL</th>
                                                <td>{visit.rightEye.cyl || "—"}</td>
                                                <td>{visit.rightEye.axis || "—"}</td>
                                                <td>{visit.leftEye.cyl || "—"}</td>
                                                <td>{visit.leftEye.axis || "—"}</td>
                                            </tr>

                                            <tr>
                                                <th>ADD</th>
                                                <td>{visit.rightEye.add || "—"}</td>
                                                <td>—</td>
                                                <td>{visit.leftEye.add || "—"}</td>
                                                <td>—</td>
                                            </tr>
                                            </tbody>
                                        </table>
                                    </div>

                                    <p className="previous-notes">
                                        PD: {visit.pd ?? "—"} mm
                                        {visit.notes && ` | ${visit.notes}`}
                                    </p>

                                    <div className="previous-visit-actions">
                                        <button
                                            type="button"
                                            className="prescription-edit-button"
                                            onClick={() => handleEditVisit(visit)}
                                        >
                                            <Pencil size={16} /> Edit Prescription
                                        </button>
                                        <button
                                            type="button"
                                            className="prescription-delete-button"
                                            onClick={() =>
                                                void handleDeletePrescription(
                                                    visit.prescriptionId,
                                                )
                                            }
                                            disabled={saving}
                                        >
                                            <Trash2 size={16} /> Delete Prescription
                                        </button>
                                        <button
                                            type="button"
                                            className="order-button"
                                            onClick={() =>
                                                handleCreateOrder(
                                                    visit.prescriptionId
                                                )
                                            }
                                        >
                                            <ShoppingCart size={17} />
                                            Create Order
                                        </button>
                                    </div>
                                </article>
                            ))}
                        </div>
                    </>
                ) : (
                    <p className="empty-history">
                        {historyLoading
                            ? "Loading previous visits..."
                            : customerId === null
                                ? "Select an existing customer to view previous prescriptions."
                                : "No previous prescriptions found for this customer."}
                    </p>
                )}
            </section>
        </div>
    );
}

export default EyePrescriptionPage;
