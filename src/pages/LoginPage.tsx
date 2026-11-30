
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../AuthContext";
import type { CurrentUser } from "../services/authApi";
import {
  Eye,
  EyeOff,
  Glasses,
  LockKeyhole,
  UserRound,
} from "lucide-react";
import "./LoginPage.css";

interface CsrfResponse {
  headerName: string;
  token: string;
}

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const navigate = useNavigate();
  const { authenticate } = useAuth();

  async function handleSubmit(
      event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setError("");

    if (!username.trim() || !password) {
      setError("Please enter your username and password.");
      return;
    }

    setIsLoading(true);

    try {
      // Step 1: Retrieve the CSRF token.
      const csrfResponse = await fetch(
          "/api/auth/csrf",
          {
            method: "GET",
            credentials: "include",
          }
      );

      if (!csrfResponse.ok) {
        throw new Error("Unable to retrieve a CSRF token.");
      }

      const csrfData: CsrfResponse = await csrfResponse.json();

      // Step 2: Submit credentials with the CSRF token.
      const loginResponse = await fetch(
          "/api/auth/login",
          {
            method: "POST",
            credentials: "include",
            headers: {
              "Content-Type": "application/json",
              [csrfData.headerName]: csrfData.token,
            },
            body: JSON.stringify({
              username: username.trim(),
              password,
            }),
          }
      );

      const data: (CurrentUser & { message?: string }) | null =
          await loginResponse.json().catch(() => null);

      if (!loginResponse.ok) {
        setError(
            data?.message ??
            "Login failed. Please check your credentials."
        );
        return;
      }

      if (!data) {
        throw new Error("The login response was invalid.");
      }

      authenticate(data);

      // Step 3: Navigate after successful login.
      if (data?.mustChangePassword) {
        navigate("/change-password", { replace: true });
        return;
      }

      navigate("/dashboard", { replace: true });
    } catch (error) {
      console.error("Login error:", error);

      if (error instanceof Error) {
        setError(error.message);
      } else {
        setError("An unexpected error occurred.");
      }
    } finally {
      setIsLoading(false);
    }
  }

  return (
      <main className="login-page">
        <section className="login-visual">
          <div className="visual-brand">
            <div className="brand-icon">
              <Glasses size={30} />
            </div>
            <span>BHARGAVA OPTICALS</span>
          </div>

          <div className="visual-content">
          <span className="eyebrow">
            YOUR STORE. YOUR CONTROL.
          </span>

            <h1>
              See your business
              <br />
              with <span>clarity.</span>
            </h1>

            <p>
              Manage customers, prescriptions, orders and
              payments in one place.
            </p>
          </div>

          <div className="visual-footer">
            PRECISION IN EVERY DETAIL.
          </div>
        </section>

        <section className="login-panel">
          <div className="login-form-wrap">
            <div className="mobile-brand">
              <Glasses size={27} />
              <span>BHARGAVA OPTICALS</span>
            </div>

            <div className="form-heading">
            <span className="eyebrow">
              STORE MANAGEMENT PORTAL
            </span>
              <h2>Welcome back</h2>
              <p>Sign in to continue to your workspace.</p>
            </div>

            <form onSubmit={handleSubmit}>
              <label htmlFor="username">
                Username or email
              </label>

              <div className="input-wrap">
                <UserRound size={19} />

                <input
                    id="username"
                    type="text"
                    autoComplete="username"
                    placeholder="Enter your username or email"
                    value={username}
                    onChange={(event) =>
                        setUsername(event.target.value)
                    }
                    required
                    disabled={isLoading}
                />
              </div>

              <label htmlFor="password">Password</label>

              <div className="input-wrap">
                <LockKeyhole size={19} />

                <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(event) =>
                        setPassword(event.target.value)
                    }
                    required
                    disabled={isLoading}
                />

                <button
                    className="password-toggle"
                    type="button"
                    onClick={() =>
                        setShowPassword((current) => !current)
                    }
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    disabled={isLoading}
                >
                  {showPassword ? (
                      <EyeOff size={19} />
                  ) : (
                      <Eye size={19} />
                  )}
                </button>
              </div>

              {error && (
                  <p className="login-error" role="alert">
                    {error}
                  </p>
              )}

              <button
                  className="sign-in-button"
                  type="submit"
                  disabled={isLoading}
              >
                {isLoading ? "Signing in..." : "Sign in"}
                {!isLoading && (
                    <span aria-hidden="true"> →</span>
                )}
              </button>
            </form>

            <div className="secure-note">
              <LockKeyhole size={15} />
              <span>
              Secure access for authorized personnel only
            </span>
            </div>

            <p className="login-copyright">
              © {new Date().getFullYear()} Bhargava Opticals
            </p>
          </div>
        </section>
      </main>
  );
}
