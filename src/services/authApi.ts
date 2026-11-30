
import { apiRequest, getCsrfToken } from "./api";

export interface CurrentUser {
    userId: number;
    username: string;
    fullName: string;
    role: string;
    mustChangePassword?: boolean;
}

export async function getCurrentUser(): Promise<CurrentUser> {
    return apiRequest<CurrentUser>("/auth/me");
}

export async function initializeAuth(): Promise<void> {
    await getCsrfToken();
}

export async function logout(): Promise<void> {
    await apiRequest<void>("/auth/logout", {
        method: "POST",
    });
}
