import { useEffect, useRef, useState } from "react";
import { CheckCircle2, CircleAlert, LoaderCircle, ShieldCheck } from "lucide-react";
import "../styles/Login.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api/auth";

function VerifyEmail() {
  const verificationStarted = useRef(false);
  const [status, setStatus] = useState("verifying");
  const [message, setMessage] = useState("Verifying your email address...");

  useEffect(() => {
    if (verificationStarted.current) return;
    verificationStarted.current = true;

    const verifyEmail = async () => {
      const token = new URLSearchParams(window.location.search).get("token");

      if (!token) {
        setStatus("error");
        setMessage("Verification token is missing.");
        return;
      }

      try {
        const csrfResponse = await fetch(`${API_URL}/csrf-token`, {
          credentials: "include",
        });
        const csrfData = await csrfResponse.json();
        if (!csrfResponse.ok || !csrfData.csrfToken) {
          throw new Error("Unable to start verification. Please try again.");
        }

        const response = await fetch(`${API_URL}/verify-email`, {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            "X-CSRF-Token": csrfData.csrfToken,
          },
          body: JSON.stringify({ token }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Email verification failed.");

        setStatus("success");
        setMessage(data.message || "Your email has been verified.");
      } catch (error) {
        setStatus("error");
        setMessage(error.message || "Something went wrong.");
      }
    };

    verifyEmail();
  }, []);

  const StatusIcon = status === "verifying"
    ? LoaderCircle
    : status === "success"
      ? CheckCircle2
      : CircleAlert;

  return (
    <main className="login-page">
      <section className="login-card auth-secondary-card">
        <header className="login-header">
          <div className="auth-brand-logo"><img src="/krammer-logo.png" alt="Krammer" /></div>
          <div className={`auth-result-icon ${status}`}>
            <StatusIcon className={status === "verifying" ? "loading-spinner" : undefined} size={34} strokeWidth={1.8} />
          </div>
          <h2>
            {status === "verifying"
              ? "Verifying Email"
              : status === "success"
                ? "Email Verified!"
                : "Verification Failed"}
          </h2>
          <p role="status" aria-live="polite">{message}</p>
        </header>

        {(status === "success" || status === "error") && (
          <a className="login-button auth-button-link" href="/">
            {status === "success" ? "CONTINUE TO LOGIN" : "RETURN TO LOGIN"}
          </a>
        )}

        <div className="security-note">
          <ShieldCheck size={15} />
          <span>Secure Authentication</span>
        </div>
      </section>
    </main>
  );
}

export default VerifyEmail;
