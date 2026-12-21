
import { useEffect, useRef, useState } from "react";

const API_URL = "http://localhost:5000/api/auth";

function VerifyEmail() {
  const verificationStarted = useRef(false);
  const [status, setStatus] = useState("verifying");
  const [message, setMessage] = useState("Verifying your email...");

  useEffect(() => {
    // React StrictMode re-runs effects in development. A one-time token
    // must only be submitted once from this page instance.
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

        if (!response.ok) {
          throw new Error(data.message || "Email verification failed.");
        }

        setStatus("success");
        setMessage(data.message || "Your email has been verified.");
      } catch (error) {
        setStatus("error");
        setMessage(error.message);
      }
    };

    verifyEmail();
  }, []);

  return (
    <main style={styles.container}>
      <section style={styles.card}>
        <h1>Krammer</h1>

        <div style={styles.icon}>
          {status === "verifying" ? "⏳" : status === "success" ? "✓" : "!"}
        </div>

        <h2>
          {status === "verifying"
            ? "Verifying Email"
            : status === "success"
              ? "Email Verified!"
              : "Verification Failed"}
        </h2>

        <p>{message}</p>

        {status === "success" && (
          <a href="/" style={styles.button}>
            Continue to Login
          </a>
        )}

        {status === "error" && (
          <a href="/" style={styles.button}>
            Return to Login
          </a>
        )}
      </section>
    </main>
  );
}

const styles = {
  container: {
    minHeight: "100vh",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    background: "#10069f",
    padding: "20px",
    fontFamily: "Arial, sans-serif",
  },
  card: {
    width: "100%",
    maxWidth: "420px",
    padding: "40px 30px",
    background: "#ffffff",
    borderRadius: "16px",
    textAlign: "center",
    boxShadow: "0 12px 35px rgba(0,0,0,0.15)",
  },
  icon: {
    fontSize: "42px",
    margin: "20px 0",
  },
  button: {
    display: "inline-block",
    marginTop: "20px",
    padding: "12px 24px",
    background: "#10069f",
    color: "#ffffff",
    textDecoration: "none",
    borderRadius: "8px",
  },
};

export default VerifyEmail;
