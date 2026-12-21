import { GoogleLogin } from "@react-oauth/google";

function GoogleButton({ onSuccess, onError }) {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  if (!clientId) {
    return (
      <button type="button" className="google-button" onClick={onError}>
        <span aria-hidden="true">G</span>
        <span>Continue with Google</span>
      </button>
    );
  }

  return (
    <div className="google-button google-button-provider">
      <GoogleLogin
        onSuccess={onSuccess}
        onError={onError}
        text="continue_with"
        shape="rectangular"
        theme="outline"
        size="large"
        width="320"
      />
    </div>
  );
}

export default GoogleButton;
