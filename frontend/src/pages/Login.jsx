import { useState } from "react";
import { LoaderCircle, ShieldCheck } from "lucide-react";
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

function LoadingContent({ children }) {
  return (
    <span className="button-loading-content" role="status" aria-live="polite">
      <LoaderCircle className="loading-spinner" size={17} aria-hidden="true" />
      <span>{children}</span>
    </span>
  );
}

function Login() {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [registrationPhoneNumber, setRegistrationPhoneNumber] = useState("");
  const [registrationOtp, setRegistrationOtp] = useState("");
  const [registrationOtpSent, setRegistrationOtpSent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("info");
  const [loading, setLoading] = useState(false);
  const [loadingAction, setLoadingAction] = useState("");
  const [phoneMode, setPhoneMode] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState("+91");
  const [phoneName, setPhoneName] = useState("");
  const [phoneOtp, setPhoneOtp] = useState("");
  const [phoneOtpSent, setPhoneOtpSent] = useState(false);
  const [phoneDeliveryStatus, setPhoneDeliveryStatus] = useState("");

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
    if (mode === "register" && registrationPhoneNumber.trim() && !/^\+[1-9]\d{7,14}$/.test(registrationPhoneNumber.replace(/[\s()-]/g, ""))) {
      nextErrors.registrationPhoneNumber = "Enter a valid phone number with country code, or leave it blank.";
    }
    if (mode === "register" && registrationOtpSent && !/^\d{6}$/.test(registrationOtp)) {
      nextErrors.registrationOtp = "Enter the 6-digit verification code.";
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
    if (loading || !validateForm()) return;

    const action = mode;
    setLoading(true);
    setLoadingAction(action);
    try {
      const csrfToken = await getCsrfToken();
      const normalizedRegistrationPhone = registrationPhoneNumber.replace(/[\s()-]/g, "");
      const phoneRegistration = mode === "register" && Boolean(normalizedRegistrationPhone);
      const endpoint = mode === "register"
        ? phoneRegistration
          ? registrationOtpSent ? "register/verify-phone-otp" : "register/send-phone-otp"
          : "register"
        : mode === "forgot" ? "forgot-password" : "login";
      const body = mode === "register"
        ? phoneRegistration && registrationOtpSent
          ? { phoneNumber: normalizedRegistrationPhone, otp: registrationOtp }
          : { name: name.trim(), email: email.trim(), password, ...(phoneRegistration ? { phoneNumber: normalizedRegistrationPhone } : {}) }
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
        if (phoneRegistration && !registrationOtpSent) {
          setRegistrationOtpSent(true);
          setMessageType("info");
          setMessage(data.message || "OTP request accepted. Check the SMS delivery status before entering the code.");
        } else {
          setMessage(data.message || (data.verificationEmailSent
            ? "Account created! Check your inbox for the Krammer verification email."
            : "Account created. Please request a verification email."));
          setRegistrationOtpSent(false);
          setRegistrationOtp("");
          setRegistrationPhoneNumber("");
          setMode("login");
          setPassword("");
          setConfirmPassword("");
        }
      } else {
        window.location.assign("/dashboard");
      }
    } catch (error) {
      setMessageType("error");
      setMessage(error.message || "Something went wrong.");
    } finally {
      setLoading(false);
      setLoadingAction("");
    }
  };

  const resendVerification = async () => {
    if (loading) return;
    setLoading(true);
    setLoadingAction("resend");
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
      setLoadingAction("");
    }
  };

  const switchMode = (nextMode) => {
    if (loading) return;
    setMode(nextMode);
    setPhoneMode(false);
    setPhoneOtpSent(false);
    setPhoneOtp("");
    setPhoneDeliveryStatus("");
    setRegistrationOtpSent(false);
    setRegistrationOtp("");
    setErrors({});
    setMessage("");
    setPassword("");
    setConfirmPassword("");
  };

  const handleGoogleLogin = async (googleResponse) => {
    if (loading) return;
    if (!googleResponse?.credential) {
      setMessageType("error");
      setMessage("Google sign-in is not configured yet. Add the Google Client ID to your environment settings.");
      return;
    }

    setLoading(true);
    setLoadingAction("google");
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

      if (!response.ok) {
        throw new Error(data.message || "Google sign-in failed. Please try again.");
      }

      window.location.assign("/dashboard");
    } catch (error) {
      setMessageType("error");
      setMessage(error.message || "Google sign-in failed.");
    } finally {
      setLoading(false);
      setLoadingAction("");
    }
  };

  const handleGoogleError = () => {
    setMessageType("error");
    setMessage("Google sign-in was cancelled or could not be started. Please try again.");
  };
  const sendPhoneOtp = async (event) => {
    event?.preventDefault?.();
    if (loading) return;
    const normalizedPhone = phoneNumber.replace(/[\s()-]/g, "");
    if (!/^\+[1-9]\d{7,14}$/.test(normalizedPhone)) {
      setMessageType("error");
      setMessage("Enter a valid phone number with country code, such as +919876543210.");
      return;
    }
    if (phoneName.trim().length < 2) {
      setMessageType("error");
      setMessage("Enter your name to continue with phone verification.");
      return;
    }
    setLoading(true);
    setLoadingAction("phone-send");
    setMessage("");
    try {
      const csrfToken = await getCsrfToken();
      const response = await fetch(`${API_URL}/auth/phone/send-otp`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
        body: JSON.stringify({ phoneNumber: normalizedPhone, name: phoneName.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to send OTP.");
      setPhoneNumber(normalizedPhone);
      setPhoneOtp("");
      setPhoneOtpSent(true);
      setPhoneDeliveryStatus("pending");
      setMessageType("info");
      setMessage(data.message || "MSG91 accepted the OTP request. SMS delivery is not confirmed yet.");
    } catch (error) {
      setMessageType("error");
      setMessage(error.message || "Unable to send OTP.");
    } finally {
      setLoading(false);
      setLoadingAction("");
    }
  };

  const resendRegistrationOtp = async () => {
    if (loading) return;
    setLoading(true);
    setLoadingAction("registration-resend");
    setMessage("");
    try {
      const csrfToken = await getCsrfToken();
      const response = await fetch(`${API_URL}/auth/register/resend-phone-otp`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to resend the registration OTP.");
      setPhoneDeliveryStatus("pending");
      setMessageType("info");
      setMessage(data.message || "MSG91 accepted the resend request. Delivery is not confirmed yet.");
    } catch (error) {
      setMessageType("error");
      setMessage(error.message || "Unable to resend the registration OTP.");
    } finally {
      setLoading(false);
      setLoadingAction("");
    }
  };

  const checkPhoneOtpStatus = async () => {
    if (loading) return;
    setLoading(true);
    setLoadingAction("phone-status");
    setMessage("");
    try {
      const response = await fetch(`${API_URL}/auth/phone/status`, {
        method: "GET",
        credentials: "include",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to check SMS delivery status.");
      setPhoneDeliveryStatus(data.status || "pending");
      setMessageType(data.status === "failed" ? "error" : data.status === "delivered" ? "success" : "info");
      setMessage(data.message || "Delivery status is not available yet.");
    } catch (error) {
      setMessageType("error");
      setMessage(error.message || "Unable to check SMS delivery status.");
    } finally {
      setLoading(false);
      setLoadingAction("");
    }
  };

  const verifyPhoneOtp = async (event) => {
    event.preventDefault();
    if (loading) return;
    if (!/^\d{6}$/.test(phoneOtp)) {
      setMessageType("error");
      setMessage("Enter the 6-digit OTP sent to your phone.");
      return;
    }
    setLoading(true);
    setLoadingAction("phone-verify");
    setMessage("");
    try {
      const csrfToken = await getCsrfToken();
      const response = await fetch(`${API_URL}/auth/phone/verify-otp`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
        body: JSON.stringify({ phoneNumber, otp: phoneOtp }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Phone verification failed.");
      window.location.assign("/dashboard");
    } catch (error) {
      setMessageType("error");
      setMessage(error.message || "Phone verification failed.");
    } finally {
      setLoading(false);
      setLoadingAction("");
    }
  };


  const submitLabel = mode === "login" ? "LOGIN" : mode === "register" ? registrationOtpSent ? "VERIFY PHONE & CREATE ACCOUNT" : registrationPhoneNumber.trim() ? "SEND OTP & CONTINUE" : "CREATE ACCOUNT" : "SEND RESET LINK";
  const loadingLabel = loadingAction === "login"
    ? "LOGGING IN..."
    : loadingAction === "register"
      ? "CREATING ACCOUNT..."
      : loadingAction === "forgot"
        ? "SENDING RESET LINK..."
        : loadingAction === "google"
          ? "CONNECTING TO GOOGLE..."
          : "PLEASE WAIT...";

  return (
    <main className="login-page">
      <section className={`login-card ${mode === "register" ? "register-card" : ""}`}>
        <aside className="login-brand-panel">
          <div className="brand-logo-wrap">
            <img className="brand-logo" src="/krammer-logo.png" alt="Krammer" />
          </div>
        </aside>

        <div className="login-form-panel">
          <header className="login-header">
            <h2>{mode === "login" ? "Welcome Back!" : mode === "register" ? "Create Account" : "Forgot Password?"}</h2>
            <p>{mode === "login" ? "Please login to your account" : mode === "register" ? "Create your Krammer account" : "Enter your email to receive a reset link"}</p>
          </header>

          {mode === "login" && (
            <div className="auth-method-switch" role="tablist" aria-label="Choose login method">
              <button type="button" role="tab" aria-selected={!phoneMode}
                className={!phoneMode ? "active" : ""}
                onClick={() => { setPhoneMode(false); setMessage(""); }}>
                Email
              </button>
              <button type="button" role="tab" aria-selected={phoneMode}
                className={phoneMode ? "active" : ""}
                onClick={() => { setPhoneMode(true); setMessage(""); }}>
                Phone number
              </button>
            </div>
          )}

          {(!phoneMode || mode !== "login") && (
          <form onSubmit={submitForm} noValidate>
            {mode === "register" && (
              <InputField
                label="Full Name"
                type="text"
                placeholder="Enter your full name"
                value={name}
                onChange={(event) => { setName(event.target.value); clearFieldError("name"); }}
                error={errors.name}
                autoComplete="name"
                disabled={registrationOtpSent}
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
              disabled={mode === "register" && registrationOtpSent}
            />

            {mode !== "forgot" && (
              <InputField
                label="Password"
                type="password"
                placeholder={mode === "register" ? "Create a password (8+ characters)" : "Enter your password"}
                value={password}
                onChange={(event) => { setPassword(event.target.value); clearFieldError("password"); }}
                error={errors.password}
                showPassword={showPassword}
                onTogglePassword={() => setShowPassword((previous) => !previous)}
                autoComplete={mode === "register" ? "new-password" : "current-password"}
                disabled={mode === "register" && registrationOtpSent}
              />
            )}

            {mode === "register" && (
              <InputField
                label="Mobile Number (Optional)"
                type="tel"
                placeholder="+91 9876543210"
                value={registrationPhoneNumber}
                onChange={(event) => { setRegistrationPhoneNumber(event.target.value); clearFieldError("registrationPhoneNumber"); }}
                error={errors.registrationPhoneNumber}
                autoComplete="tel"
                disabled={registrationOtpSent}
              />
            )}

            {mode === "register" && registrationOtpSent && (
              <InputField
                label="Phone Verification Code"
                type="text"
                placeholder="Enter 6-digit OTP"
                value={registrationOtp}
                onChange={(event) => { setRegistrationOtp(event.target.value.replace(/\D/g, "").slice(0, 6)); clearFieldError("registrationOtp"); }}
                error={errors.registrationOtp}
                autoComplete="one-time-code"
              />
            )}

            {mode === "register" && registrationOtpSent && (
              <div className="registration-otp-actions">
                <button type="button" className="text-action" disabled={loading} onClick={resendRegistrationOtp}>
                  {loading && loadingAction === "registration-resend"
                    ? <LoadingContent>RESENDING OTP...</LoadingContent>
                    : "Resend verification code"}
                </button>
                <button type="button" className="text-action phone-status-action" disabled={loading} onClick={checkPhoneOtpStatus}>
                  {loading && loadingAction === "phone-status"
                    ? <LoadingContent>CHECKING DELIVERY...</LoadingContent>
                    : "Check SMS delivery"}
                </button>
              </div>
            )}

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
                disabled={registrationOtpSent}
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
              {loading ? <LoadingContent>{loadingLabel}</LoadingContent> : submitLabel}
            </button>

            {message && <p className={`status-message ${messageType}`} role="status">{message}</p>}
            {mode === "login" && message.includes("verify your email") && (
              <button type="button" className="text-action" onClick={resendVerification} disabled={loading}>
                {loading && loadingAction === "resend"
                  ? <LoadingContent>RESENDING EMAIL...</LoadingContent>
                  : "Resend verification email"}
              </button>
            )}
          </form>
          )}

          {mode === "login" && !phoneMode && (
            <>
              <div className="separator"><span></span><p>OR</p><span></span></div>
              {loading && loadingAction === "google" ? (
                <button type="button" className="google-button" disabled>
                  <LoadingContent>CONNECTING TO GOOGLE...</LoadingContent>
                </button>
              ) : (
                <GoogleButton onSuccess={handleGoogleLogin} onError={handleGoogleError} />
              )}
            </>
          )}

          {mode === "login" && phoneMode && (
            <section className="phone-auth-panel" aria-label="Phone number login">
              <div className="phone-auth-heading">
                <h3>{phoneOtpSent ? "Verify your number" : "Sign in with your phone"}</h3>
                <p>{phoneOtpSent ? "Enter the one-time code sent to your mobile. New users will create an account after verification." : "New to Krammer? Your account will be created after verification. Existing phone accounts can sign in here."}</p>
              </div>
              <form onSubmit={phoneOtpSent ? verifyPhoneOtp : sendPhoneOtp} noValidate>
                {!phoneOtpSent ? (
                  <>
                    <label className="input-label" htmlFor="phone-name">Your Name</label>
                    <div className="input-wrapper">
                      <input id="phone-name" type="text" autoComplete="name" placeholder="Enter your name"
                        value={phoneName} onChange={(event) => setPhoneName(event.target.value)} />
                    </div>
                    <label className="input-label phone-label" htmlFor="phone-number">Mobile Number</label>
                    <div className="input-wrapper">
                      <input id="phone-number" type="tel" inputMode="tel" autoComplete="tel"
                        placeholder="+919876543210" value={phoneNumber}
                        onChange={(event) => setPhoneNumber(event.target.value)} />
                    </div>
                    <button type="submit" className="login-button phone-action" disabled={loading}>
                      {loading && loadingAction === "phone-send"
                        ? <LoadingContent>SENDING OTP...</LoadingContent>
                        : "SEND OTP"}
                    </button>
                  </>
                ) : (
                  <>
                    <p className="phone-otp-hint">Enter the 6-digit code sent to {phoneNumber}.</p>
                    <label className="input-label" htmlFor="phone-otp">Verification Code</label>
                    <div className="input-wrapper">
                      <input id="phone-otp" type="text" inputMode="numeric" autoComplete="one-time-code"
                        placeholder="Enter 6-digit OTP" maxLength={6} value={phoneOtp}
                        onChange={(event) => setPhoneOtp(event.target.value.replace(/\D/g, "").slice(0, 6))} />
                    </div>
                    <button type="submit" className="login-button phone-action" disabled={loading}>
                      {loading && loadingAction === "phone-verify"
                        ? <LoadingContent>VERIFYING OTP...</LoadingContent>
                        : "VERIFY & LOGIN"}
                    </button>
                    <button type="button" className="text-action" disabled={loading}
                      onClick={() => { setPhoneOtpSent(false); setPhoneOtp(""); setPhoneDeliveryStatus(""); setMessage(""); }}>
                      Change phone number
                    </button>
                    <button type="button" className="text-action" disabled={loading}
                      onClick={sendPhoneOtp}>
                      {loading && loadingAction === "phone-send"
                        ? <LoadingContent>RESENDING OTP...</LoadingContent>
                        : "Resend OTP"}
                    </button>
                    <button type="button" className="text-action phone-status-action" disabled={loading}
                      onClick={checkPhoneOtpStatus}>
                      {loading && loadingAction === "phone-status"
                        ? <LoadingContent>CHECKING DELIVERY...</LoadingContent>
                        : "Check SMS delivery"}
                    </button>
                    {phoneDeliveryStatus === "failed" && (
                      <p className="phone-delivery-help">The SMS was not delivered. Check the MSG91 OTP logs for the failure reason, then try resending after fixing the issue.</p>
                    )}
                  </>
                )}
              </form>
              {message && <p className={`status-message ${messageType}`} role="status">{message}</p>}
            </section>
          )}

          <footer className="login-footer">
            <p>{mode === "login" ? "Don't have an account?" : "Already have an account?"}</p>
            <a href={mode === "login" ? "#create-account" : "#login"} onClick={(event) => {
              event.preventDefault();
              switchMode(mode === "login" ? "register" : "login");
            }}>{mode === "login" ? "Create Account" : "Back to Login"}</a>
          </footer>

          <div className="security-note"><ShieldCheck size={15} /><span>Secure Authentication</span></div>
        </div>
      </section>
    </main>
  );
}

export default Login;
