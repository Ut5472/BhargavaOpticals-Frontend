import { useEffect, useState, type FormEvent } from "react";
import {
    ArrowLeft,
    Check,
    Edit2,
    Moon,
    Plus,
    Save,
    Sun,
    UserRound,
    X,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTheme } from "../ThemeContext";
import { getCurrentUser, type CurrentUser } from "../services/authApi";
import { apiRequest } from "../services/api";
import "./SettingsPage.css";

type UserRole = "ROLE_ADMIN" | "ROLE_STAFF" | "ROLE_VISITOR";

type ManagedUser = {
    userId: number;
    username: string;
    fullName: string;
    role: UserRole;
    active: boolean;
    createdAt: string | null;
    contactNumber: string | null;
};

type UserForm = {
    username: string;
    password: string;
    fullName: string;
    role: UserRole;
    active: boolean;
    contactNumber: string;
};

const roleLabels: Record<UserRole, string> = {
    ROLE_ADMIN: "Admin",
    ROLE_STAFF: "Staff",
    ROLE_VISITOR: "Visitor",
};

function createEmptyUserForm(): UserForm {
    return {
        username: "",
        password: "",
        fullName: "",
        role: "ROLE_STAFF",
        active: true,
        contactNumber: "",
    };
}

function formatCreatedAt(value: string | null) {
    if (!value) return "—";
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? "—"
        : date.toLocaleDateString("en-IN");
}

export default function SettingsPage() {
    const navigate = useNavigate();
    const { theme, setTheme } = useTheme();
    const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
    const [accountError, setAccountError] = useState("");

    const [passwordFormOpen, setPasswordFormOpen] = useState(false);
    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [passwordSaving, setPasswordSaving] = useState(false);
    const [passwordError, setPasswordError] = useState("");
    const [passwordMessage, setPasswordMessage] = useState("");

    const [users, setUsers] = useState<ManagedUser[]>([]);
    const [usersLoading, setUsersLoading] = useState(true);
    const [usersError, setUsersError] = useState("");
    const [userFormOpen, setUserFormOpen] = useState(false);
    const [editingUser, setEditingUser] = useState<ManagedUser | null>(null);
    const [userForm, setUserForm] = useState<UserForm>(createEmptyUserForm);
    const [userSaving, setUserSaving] = useState(false);

    useEffect(() => {
        let isCurrentPage = true;
        getCurrentUser()
            .then((user) => {
                if (isCurrentPage) setCurrentUser(user);
            })
            .catch((error: unknown) => {
                if (isCurrentPage) {
                    setAccountError(
                        error instanceof Error
                            ? error.message
                            : "Unable to load account settings.",
                    );
                }
            });
        return () => {
            isCurrentPage = false;
        };
    }, []);

    useEffect(() => {
        if (currentUser?.role !== "ROLE_ADMIN") return;

        let isCurrentPage = true;
        apiRequest<{ users: ManagedUser[] }>("/admin/users")
            .then((response) => {
                if (!response || !Array.isArray(response.users)) {
                    throw new Error("The users response has an invalid format.");
                }
                if (isCurrentPage) setUsers(response.users);
            })
            .catch((error: unknown) => {
                if (isCurrentPage) {
                    setUsersError(
                        error instanceof Error
                            ? error.message
                            : "Unable to load users.",
                    );
                }
            })
            .finally(() => {
                if (isCurrentPage) setUsersLoading(false);
            });

        return () => {
            isCurrentPage = false;
        };
    }, [currentUser]);

    const submitPasswordChange = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setPasswordError("");
        setPasswordMessage("");

        if (newPassword !== confirmPassword) {
            setPasswordError("New password and confirmation do not match.");
            return;
        }

        setPasswordSaving(true);
        try {
            await apiRequest<void>("/auth/change-password", {
                method: "POST",
                body: JSON.stringify({ currentPassword, newPassword }),
            });
            setCurrentPassword("");
            setNewPassword("");
            setConfirmPassword("");
            setPasswordMessage("Password changed successfully.");
            setPasswordFormOpen(false);
        } catch (error) {
            setPasswordError(
                error instanceof Error
                    ? error.message
                    : "Unable to change password.",
            );
        } finally {
            setPasswordSaving(false);
        }
    };

    const openAddUserForm = () => {
        setEditingUser(null);
        setUserForm(createEmptyUserForm());
        setUsersError("");
        setUserFormOpen(true);
    };

    const openEditUserForm = (user: ManagedUser) => {
        setEditingUser(user);
        setUserForm({
            username: user.username,
            password: "",
            fullName: user.fullName,
            role: user.role,
            active: user.active,
            contactNumber: user.contactNumber ?? "",
        });
        setUsersError("");
        setUserFormOpen(true);
    };

    const closeUserForm = () => {
        setUserFormOpen(false);
        setEditingUser(null);
        setUserForm(createEmptyUserForm());
    };

    const saveUser = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setUsersError("");
        setUserSaving(true);

        const commonFields = {
            username: userForm.username.trim(),
            fullName: userForm.fullName.trim(),
            role: userForm.role,
            active: userForm.active,
            contactNumber: userForm.contactNumber.trim() || null,
        };

        try {
            const user = editingUser
                ? await apiRequest<ManagedUser>(
                      `/admin/users/${editingUser.userId}`,
                      {
                          method: "PUT",
                          body: JSON.stringify(commonFields),
                      },
                  )
                : await apiRequest<ManagedUser>("/admin/users", {
                      method: "POST",
                      body: JSON.stringify({
                          ...commonFields,
                          password: userForm.password,
                      }),
                  });

            if (!user || !Number.isInteger(user.userId)) {
                throw new Error("The user save response has an invalid format.");
            }
            setUsers((current) =>
                editingUser
                    ? current.map((entry) =>
                          entry.userId === user.userId ? user : entry,
                      )
                    : [...current, user],
            );
            closeUserForm();
        } catch (error) {
            setUsersError(
                error instanceof Error ? error.message : "Unable to save user.",
            );
        } finally {
            setUserSaving(false);
        }
    };

    const toggleUserActive = async (user: ManagedUser) => {
        setUsersError("");
        setUserSaving(true);
        try {
            const updatedUser = await apiRequest<ManagedUser>(
                `/admin/users/${user.userId}`,
                {
                    method: "PUT",
                    body: JSON.stringify({
                        username: user.username,
                        fullName: user.fullName,
                        role: user.role,
                        active: !user.active,
                        contactNumber: user.contactNumber,
                    }),
                },
            );
            setUsers((current) =>
                current.map((entry) =>
                    entry.userId === updatedUser.userId ? updatedUser : entry,
                ),
            );
        } catch (error) {
            setUsersError(
                error instanceof Error
                    ? error.message
                    : "Unable to update user status.",
            );
        } finally {
            setUserSaving(false);
        }
    };

    const isAdmin = currentUser?.role === "ROLE_ADMIN";

    return (
        <main className="settings-page">
            <div className="settings-container">
                <button
                    className="settings-back"
                    type="button"
                    onClick={() => navigate("/dashboard")}
                >
                    <ArrowLeft size={17} />
                    Back to Dashboard
                </button>

                <header className="settings-heading">
                    <span className="settings-eyebrow">PREFERENCES</span>
                    <h1>Settings</h1>
                    <p>Personalize your appearance and manage account security.</p>
                </header>

                {accountError && (
                    <div className="settings-error" role="alert">{accountError}</div>
                )}

                <section className="settings-card" aria-labelledby="appearance-heading">
                    <div className="settings-card-heading">
                        <div>
                            <h2 id="appearance-heading">Appearance</h2>
                            <p>Choose a theme for all pages in the application.</p>
                        </div>
                    </div>

                    <div className="theme-choice-list" role="group" aria-label="Color theme">
                        <button
                            type="button"
                            className={`theme-choice ${theme === "light" ? "selected" : ""}`}
                            aria-pressed={theme === "light"}
                            onClick={() => setTheme("light")}
                        >
                            <span className="theme-choice-icon light-icon"><Sun size={21} /></span>
                            <span className="theme-choice-copy">
                                <strong>Light theme</strong>
                                <small>Bright and clear</small>
                            </span>
                            {theme === "light" && <Check className="theme-choice-check" size={18} />}
                        </button>
                        <button
                            type="button"
                            className={`theme-choice ${theme === "dark" ? "selected" : ""}`}
                            aria-pressed={theme === "dark"}
                            onClick={() => setTheme("dark")}
                        >
                            <span className="theme-choice-icon dark-icon"><Moon size={21} /></span>
                            <span className="theme-choice-copy">
                                <strong>Dark theme</strong>
                                <small>Comfortable in low light</small>
                            </span>
                            {theme === "dark" && <Check className="theme-choice-check" size={18} />}
                        </button>
                    </div>
                    <p className="settings-hint">Your choice is saved in this browser and applies across the app.</p>
                </section>

                <section className="settings-card" aria-labelledby="security-heading">
                    <div className="settings-card-heading">
                        <div>
                            <h2 id="security-heading">Account security</h2>
                            <p>Change your account password using your current password.</p>
                        </div>
                        {!passwordFormOpen && (
                            <button
                                type="button"
                                className="settings-primary-button"
                                onClick={() => {
                                    setPasswordError("");
                                    setPasswordMessage("");
                                    setPasswordFormOpen(true);
                                }}
                            >
                                Change Password
                            </button>
                        )}
                    </div>

                    {passwordMessage && (
                        <p className="settings-success" role="status">{passwordMessage}</p>
                    )}
                    {passwordFormOpen && (
                        <form className="settings-form" onSubmit={submitPasswordChange}>
                            <label>
                                Current password
                                <input
                                    type="password"
                                    autoComplete="current-password"
                                    required
                                    value={currentPassword}
                                    onChange={(event) => setCurrentPassword(event.target.value)}
                                />
                            </label>
                            <label>
                                New password
                                <input
                                    type="password"
                                    autoComplete="new-password"
                                    minLength={8}
                                    maxLength={72}
                                    required
                                    value={newPassword}
                                    onChange={(event) => setNewPassword(event.target.value)}
                                />
                            </label>
                            <label>
                                Confirm new password
                                <input
                                    type="password"
                                    autoComplete="new-password"
                                    minLength={8}
                                    maxLength={72}
                                    required
                                    value={confirmPassword}
                                    onChange={(event) => setConfirmPassword(event.target.value)}
                                />
                            </label>
                            {passwordError && (
                                <div className="settings-error" role="alert">{passwordError}</div>
                            )}
                            <div className="settings-form-actions">
                                <button
                                    type="button"
                                    className="settings-cancel-button"
                                    disabled={passwordSaving}
                                    onClick={() => setPasswordFormOpen(false)}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="settings-primary-button"
                                    disabled={passwordSaving}
                                >
                                    <Save size={16} />
                                    {passwordSaving ? "Saving..." : "Save Password"}
                                </button>
                            </div>
                        </form>
                    )}
                </section>

                {isAdmin && (
                    <section className="settings-card" aria-labelledby="users-heading">
                        <div className="settings-card-heading settings-users-heading">
                            <div>
                                <h2 id="users-heading">User management</h2>
                                <p>Create users, edit their details, or activate/deactivate accounts.</p>
                            </div>
                            <button
                                type="button"
                                className="settings-primary-button"
                                onClick={openAddUserForm}
                            >
                                <Plus size={16} /> Add User
                            </button>
                        </div>

                        {usersError && (
                            <div className="settings-error" role="alert">{usersError}</div>
                        )}

                        {usersLoading ? (
                            <div className="settings-users-empty">Loading users…</div>
                        ) : users.length === 0 ? (
                            <div className="settings-users-empty">No users found.</div>
                        ) : (
                            <div className="settings-users-table-wrap">
                                <table className="settings-users-table">
                                    <thead>
                                        <tr>
                                            <th>User</th>
                                            <th>Role</th>
                                            <th>Contact number</th>
                                            <th>Created</th>
                                            <th>Status</th>
                                            <th>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {users.map((user) => (
                                            <tr key={user.userId}>
                                                <td>
                                                    <strong>{user.fullName}</strong>
                                                    <small>{user.username}</small>
                                                </td>
                                                <td>{roleLabels[user.role] ?? user.role}</td>
                                                <td>{user.contactNumber || "—"}</td>
                                                <td>{formatCreatedAt(user.createdAt)}</td>
                                                <td>
                                                    <span className={`settings-user-status ${user.active ? "active" : "inactive"}`}>
                                                        {user.active ? "Active" : "Inactive"}
                                                    </span>
                                                </td>
                                                <td>
                                                    <div className="settings-user-actions">
                                                        <button
                                                            type="button"
                                                            aria-label={`Edit ${user.username}`}
                                                            onClick={() => openEditUserForm(user)}
                                                            disabled={userSaving}
                                                        >
                                                            <Edit2 size={15} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className={user.active ? "deactivate" : "activate"}
                                                            onClick={() => void toggleUserActive(user)}
                                                            disabled={userSaving}
                                                        >
                                                            {user.active ? "Deactivate" : "Activate"}
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                )}
            </div>

            {isAdmin && userFormOpen && (
                <div className="settings-modal-backdrop" role="presentation">
                    <section
                        className="settings-user-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="settings-user-form-title"
                    >
                        <div className="settings-modal-heading">
                            <div>
                                <span className="settings-eyebrow">ADMINISTRATION</span>
                                <h2 id="settings-user-form-title">
                                    {editingUser ? "Edit user" : "Add user"}
                                </h2>
                            </div>
                            <button
                                type="button"
                                aria-label="Close user form"
                                onClick={closeUserForm}
                                disabled={userSaving}
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <form className="settings-form settings-user-form" onSubmit={saveUser}>
                            <label>
                                Full name
                                <input
                                    required
                                    maxLength={100}
                                    value={userForm.fullName}
                                    onChange={(event) =>
                                        setUserForm((current) => ({
                                            ...current,
                                            fullName: event.target.value,
                                        }))
                                    }
                                />
                            </label>
                            <label>
                                Username
                                <input
                                    required
                                    maxLength={50}
                                    autoComplete="username"
                                    value={userForm.username}
                                    onChange={(event) =>
                                        setUserForm((current) => ({
                                            ...current,
                                            username: event.target.value,
                                        }))
                                    }
                                />
                            </label>
                            {!editingUser && (
                                <label>
                                    Temporary password
                                    <input
                                        required
                                        type="password"
                                        minLength={8}
                                        maxLength={72}
                                        autoComplete="new-password"
                                        value={userForm.password}
                                        onChange={(event) =>
                                            setUserForm((current) => ({
                                                ...current,
                                                password: event.target.value,
                                            }))
                                        }
                                    />
                                </label>
                            )}
                            <label>
                                Role
                                <select
                                    value={userForm.role}
                                    onChange={(event) =>
                                        setUserForm((current) => ({
                                            ...current,
                                            role: event.target.value as UserRole,
                                        }))
                                    }
                                >
                                    {Object.entries(roleLabels).map(([role, label]) => (
                                        <option key={role} value={role}>{label}</option>
                                    ))}
                                </select>
                            </label>
                            <label>
                                Contact number (optional)
                                <input
                                    type="tel"
                                    maxLength={255}
                                    value={userForm.contactNumber}
                                    onChange={(event) =>
                                        setUserForm((current) => ({
                                            ...current,
                                            contactNumber: event.target.value,
                                        }))
                                    }
                                />
                            </label>
                            {editingUser && (
                                <label className="settings-active-checkbox">
                                    <input
                                        type="checkbox"
                                        checked={userForm.active}
                                        onChange={(event) =>
                                            setUserForm((current) => ({
                                                ...current,
                                                active: event.target.checked,
                                            }))
                                        }
                                    />
                                    Account active
                                </label>
                            )}
                            {usersError && (
                                <div className="settings-error" role="alert">{usersError}</div>
                            )}
                            <div className="settings-form-actions">
                                <button
                                    type="button"
                                    className="settings-cancel-button"
                                    onClick={closeUserForm}
                                    disabled={userSaving}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="settings-primary-button"
                                    disabled={userSaving}
                                >
                                    <UserRound size={16} />
                                    {userSaving
                                        ? "Saving..."
                                        : editingUser
                                            ? "Save Changes"
                                            : "Create User"}
                                </button>
                            </div>
                        </form>
                    </section>
                </div>
            )}
        </main>
    );
}
