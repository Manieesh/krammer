
function GoogleButton({ onClick }) {
  return (
    <button
      type="button"
      className="google-button"
      onClick={onClick}
    >
      <svg
        width="19"
        height="19"
        viewBox="0 0 48 48"
        aria-hidden="true"
      >
        <path
          fill="#4285F4"
          d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11c-.5 2.5-1.9 4.7-4 6.1v5h6.5c3.8-3.5 6.1-8.6 6.1-14.8z"
        />
        <path
          fill="#34A853"
          d="M24 44c5.5 0 10.1-1.8 13.5-4.8l-6.5-5c-1.8 1.2-4.1 1.9-7 1.9-5.3 0-9.8-3.6-11.4-8.4H5.9v5.2C9.3 39.5 16 44 24 44z"
        />
        <path
          fill="#FBBC05"
          d="M12.6 27.7c-.4-1.2-.7-2.4-.7-3.7s.3-2.5.7-3.7v-5.2H5.9C4.5 17.9 3.7 21 3.7 24s.8 6.1 2.2 8.9l6.7-5.2z"
        />
        <path
          fill="#EA4335"
          d="M24 9.5c3 0 5.7 1 7.8 3l5.8-5.8C34.1 3.3 29.5 1.5 24 1.5c-8 0-14.7 4.5-18.1 11.1l6.7 5.2C14.2 13.1 18.7 9.5 24 9.5z"
        />
      </svg>

      <span>Continue with Google</span>
    </button>
  );
}

export default GoogleButton;
