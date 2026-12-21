
import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import InputField from "../components/InputField";
import GoogleButton from "../components/GoogleButton";
import "../styles/Login.css";

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");

  const validateForm = () => {
    const newErrors = {};

    if (!email.trim()) {
      newErrors.email = "Email address is required";
    } else if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    ) {
      newErrors.email = "Enter a valid email address";
    }

    if (!password) {
      newErrors.password = "Password is required";
    }

    setErrors(newErrors);

    return Object.keys(newErrors).length === 0;
  };

  const handleLogin = (event) => {
    event.preventDefault();
    setMessage("");

    if (!validateForm()) return;

    // Backend authentication will be connected in Phase 3.
    setMessage(
      "Frontend validation successful. Backend authentication is not connected yet."
    );
  };

  const handleGoogleLogin = () => {
    setMessage("Google authentication will be configured in Phase 3.");
  };

  return (
    <main className="login-page">
      <section className="login-card">

        <header className="login-header">
          <h1 className="brand-name">Krammer</h1>

          <h2>Welcome Back!</h2>

          <p>Please login to your account</p>
        </header>

        <form onSubmit={handleLogin} noValidate>

          <InputField
            label="Email Address"
            type="email"
            placeholder="Enter your email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setErrors((prev) => ({
                ...prev,
                email: "",
              }));
            }}
            error={errors.email}
            autoComplete="email"
          />

          <InputField
            label="Password"
            type="password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setErrors((prev) => ({
                ...prev,
                password: "",
              }));
            }}
            error={errors.password}
            showPassword={showPassword}
            onTogglePassword={() =>
              setShowPassword((prev) => !prev)
            }
            autoComplete="current-password"
          />

          <div className="forgot-password">
            <a
              href="#forgot-password"
              onClick={(e) => {
                e.preventDefault();
                setMessage("Password recovery will be added later.");
              }}
            >
              Forgot Password?
            </a>
          </div>

          <button type="submit" className="login-button">
            LOGIN
          </button>

          {message && (
            <p className="status-message" role="status">
              {message}
            </p>
          )}

        </form>

        <div className="separator">
          <span></span>
          <p>OR</p>
          <span></span>
        </div>

        <GoogleButton onClick={handleGoogleLogin} />

        <footer className="login-footer">
          <p>Don't have an account?</p>
          <a
            href="#create-account"
            onClick={(e) => {
              e.preventDefault();
              setMessage("Registration will be added later.");
            }}
          >
            Create Account
          </a>
        </footer>

        <div className="security-note">
          <ShieldCheck size={15} />
          <span>Secure Authentication</span>
        </div>

      </section>
    </main>
  );
}

export default Login;
