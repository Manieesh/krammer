import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import InputField from "../components/InputField";
import GoogleButton from "../components/GoogleButton";
import "../styles/Login.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

async function getCsrfToken() {
  const response = await fetch(`${API_URL}/auth/csrf-token`, {
    credentials: "include",
  });
  const data = await response.json();
  if (!response.ok || !data.csrfToken) {
    throw new Error(data.message || "Unable to start a secure request.");
  }
  return data.csrfToken;
}

function Login() {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("info");
  const [loading, setLoading] = useState(false);
  const [twoFactorChallenge, setTwoFactorChallenge] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState("");

  const clearFieldError = (field) => {
    setErrors((previous) => ({ ...previous, [field]: "" }));
  };

  const validateForm = () => {
    const nextErrors = {};
    if (mode === "register" && name.trim().length < 2) {
      nextErrors.name = "Name must contain at least 2 characters";
    }
    if (!email.trim()) {
      nextErrors.email = "Email address is required";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErrors.email = "Enter a valid email address";
    }
    if (mode !== "forgot" && !password) {
      nextErrors.password = "Password is required";
    } else if (mode === "register" && (password.length < 8 || password.length > 128)) {
      nextErrors.password = "Password must be between 8 and 128 characters";
    }
    if (mode === "register" && password !== confirmPassword) {
      nextErrors.confirmPassword = "Passwords do not match";
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const submitForm = async (event) => {
    event.preventDefault();
    setMessage("");
    if (!validateForm()) return;

    setLoading(true);
    try {
      const csrfToken = await getCsrfToken();
      const endpoint = mode === "register" ? "register" : mode === "forgot" ? "forgot-password" : "login";
      const body = mode === "register"
        ? { name: name.trim(), email: email.trim(), password }
        : mode === "forgot" ? { email: email.trim() } : { email: email.trim(), password };

      const response = await fetch(`${API_URL}/auth/${endpoint}`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": csrfToken,
        },
        body: JSON.stringify(body),
      });
      const data = await response.json();

      if (data.requiresTwoFactor) {
        setTwoFactorChallenge(true);
        setMessageType("info");
        setMessage(data.message || "Enter your authenticator code to continue.");
        return;
      }

      if (!response.ok) {
        if (data.requiresEmailVerification) {
          setMessageType("error");
          setMessage("Please verify your email before logging in. You can request another verification email below.");
        } else {
          throw new Error(data.message || "Request failed. Please try again.");
        }
        return;
      }

      setMessageType("success");
      if (mode === "forgot") {
        setMessage(data.message || "If an eligible account exists, reset instructions will be sent.");
      } else if (mode === "register") {
        setMessage(
          data.verificationEmailSent
            ? "Account created! Check your inbox for the Krammer verification email."
            : data.message || "Account created. Please request a verification email."
        );
        setMode("login");
        setPassword("");
        setConfirmPassword("");
      } else {
        window.location.assign("/dashboard");
      }
    } catch (error) {
      setMessageType("error");
      setMessage(error.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  const resendVerification = async () => {
    setLoading(true);
    setMessage("");
    try {
      const csrfToken = await getCsrfToken();
      const response = await fetch(`${API_URL}/auth/resend-verification`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": csrfToken,
        },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to resend email.");
      setMessageType("success");
      setMessage(data.message);
    } catch (error) {
      setMessageType("error");
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setErrors({});
    setMessage("");
    setPassword("");
    setConfirmPassword("");
  };

  const handleGoogleLogin = async (googleResponse) => {
    if (!googleResponse?.credential) {
      setMessageType("error");
      setMessage("Google sign-in is not configured yet. Add the Google Client ID to your environment settings.");
      return;
    }

    setLoading(true);
    setMessage("");
    try {
      const csrfToken = await getCsrfToken();
      const response = await fetch(`${API_URL}/auth/google`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": csrfToken,
        },
        body: JSON.stringify({ credential: googleResponse.credential }),
      });
      const data = await response.json();

      if (data.requiresTwoFactor) {
        setTwoFactorChallenge(true);
        setMessageType("info");
        setMessage(data.message || "Enter your authenticator code to continue.");
        return;
      }

      if (!response.ok) {
        throw new Error(data.message || "Google sign-in failed. Please try again.");
      }

      window.location.assign("/dashboard");
    } catch (error) {
      setMessageType("error");
      setMessage(error.message || "Google sign-in failed.");
    } finally {
      setLoading(false);
    }
  };

  const verifyTwoFactorLogin = async (event) => {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    try {
      const csrfToken = await getCsrfToken();
      const response = await fetch(API_URL + "/auth/2fa/login/verify", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
        body: JSON.stringify({ code: twoFactorCode.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Verification failed.");
      window.location.assign("/dashboard");
    } catch (error) {
      setMessageType("error");
      setMessage(error.message || "Unable to verify your code.");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleError = () => {
    setMessageType("error");
    setMessage("Google sign-in was cancelled or could not be started. Please try again.");
  };

  return (
    <main className="login-page">
      <section className="login-card">
        <header className="login-header">
          <h1 className="brand-name">Krammer</h1>
          <h2>{twoFactorChallenge ? "Two-Step Verification" : mode === "login" ? "Welcome Back!" : mode === "register" ? "Create Account" : "Forgot Password?"}</h2>
          <p>{twoFactorChallenge ? "Verify it is really you" : mode === "login" ? "Please login to your account" : mode === "register" ? "Create your Krammer account" : "Enter your email to receive a reset link"}</p>
        </header>

        <form onSubmit={twoFactorChallenge ? verifyTwoFactorLogin : submitForm} noValidate>
          {twoFactorChallenge && (
            <div className="two-factor-login">
              <p className="two-factor-login-help">Enter the six-digit code from your authenticator app, or use an unused recovery code.</p>
              <label className="input-label" htmlFor="login-2fa-code">Authenticator or recovery code</label>
              <input id="login-2fa-code" className="two-factor-code-input" value={twoFactorCode} onChange={(event) => setTwoFactorCode(event.target.value.toUpperCase().slice(0, 19))} placeholder="000000 or XXXX-XXXX-XXXX-XXXX" autoComplete="one-time-code" />
              <button type="submit" className="login-button" disabled={loading || !twoFactorCode.trim()}>{loading ? "VERIFYING..." : "VERIFY AND SIGN IN"}</button>
              <button type="button" className="text-action" onClick={() => { setTwoFactorChallenge(false); setTwoFactorCode(""); setMessage(""); }}>Back to login</button>
            </div>
          )}
          {!twoFactorChallenge && (
            <>
          {mode === "register" && (
            <InputField
              label="Full Name"
              type="text"
              placeholder="Enter your full name"
              value={name}
              onChange={(event) => { setName(event.target.value); clearFieldError("name"); }}
              error={errors.name}
              autoComplete="name"
            />
          )}

          <InputField
            label="Email Address"
            type="email"
            placeholder="Enter your email"
            value={email}
            onChange={(event) => { setEmail(event.target.value); clearFieldError("email"); }}
            error={errors.email}
            autoComplete="email"
          />

          {mode !== "forgot" && <InputField
            label="Password"
            type="password"
            placeholder={mode === "register" ? "Create a password (8+ characters)" : "Enter your password"}
            value={password}
            onChange={(event) => { setPassword(event.target.value); clearFieldError("password"); }}
            error={errors.password}
            showPassword={showPassword}
            onTogglePassword={() => setShowPassword((previous) => !previous)}
            autoComplete={mode === "register" ? "new-password" : "current-password"}
          />}

          {mode === "register" && (
            <InputField
              label="Confirm Password"
              type="password"
              placeholder="Re-enter your password"
              value={confirmPassword}
              onChange={(event) => { setConfirmPassword(event.target.value); clearFieldError("confirmPassword"); }}
              error={errors.confirmPassword}
              showPassword={showPassword}
              onTogglePassword={() => setShowPassword((previous) => !previous)}
              autoComplete="new-password"
            />
          )}

          {mode === "login" && (
            <div className="forgot-password">
              <a href="#forgot-password" onClick={(event) => {
                event.preventDefault();
                setMessageType("info");
                switchMode("forgot");
              }}>Forgot Password?</a>
            </div>
          )}

          <button type="submit" className="login-button" disabled={loading}>
            {loading ? "PLEASE WAIT..." : mode === "login" ? "LOGIN" : mode === "register" ? "CREATE ACCOUNT" : "SEND RESET LINK"}
          </button>

          {message && <p className={`status-message ${messageType}`} role="status">{message}</p>}
          {mode === "login" && message.includes("verify your email") && (
            <button type="button" className="text-action" onClick={resendVerification} disabled={loading}>
              Resend verification email
            </button>
          )}
            </>
          )}
        </form>

        {!twoFactorChallenge && mode === "login" && (
          <>
            <div className="separator"><span></span><p>OR</p><span></span></div>
            <GoogleButton onSuccess={handleGoogleLogin} onError={handleGoogleError} />
          </>
        )}

        <footer className="login-footer">
          <p>{mode === "login" ? "Don't have an account?" : "Already have an account?"}</p>
          <a href={mode === "login" ? "#create-account" : "#login"} onClick={(event) => {
            event.preventDefault();
            switchMode(mode === "login" ? "register" : "login");
          }}>{mode === "login" ? "Create Account" : "Back to Login"}</a>
        </footer>

        <div className="security-note"><ShieldCheck size={15} /><span>Secure Authentication</span></div>
      </section>
    </main>
  );
}

export default Login;
