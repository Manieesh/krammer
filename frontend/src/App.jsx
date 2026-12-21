import { useEffect, useState } from "react";
import Login from "./pages/Login";
import VerifyEmail from "./pages/VerifyEmail";

function App() {
  const [isVerificationPage, setIsVerificationPage] = useState(false);

  useEffect(() => {
    setIsVerificationPage(
      window.location.pathname === "/verify-email"
    );
  }, []);

  return isVerificationPage ? <VerifyEmail /> : <Login />;
}

export default App;