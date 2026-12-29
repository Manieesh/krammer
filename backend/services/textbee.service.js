const TEXTBEE_API_BASE_URL = "https://api.textbee.dev/api/v1";

export async function sendTextbeeSms({ recipient, message }) {
  const apiKey = process.env.TEXTBEE_API_KEY;
  const deviceId = process.env.TEXTBEE_DEVICE_ID;

  if (!apiKey || !deviceId) {
    throw new Error("TextBee API credentials are not configured.");
  }
  if (!/^\\+?[1-9]\\d{7,14}$/.test(recipient)) {
    throw new Error("Recipient must be a valid international phone number.");
  }
  if (typeof message !== "string" || !message.trim() || message.length > 1600) {
    throw new Error("SMS message is invalid.");
  }

  const response = await fetch(`${TEXTBEE_API_BASE_URL}/gateway/send-sms`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
    },
    body: JSON.stringify({
      deviceId,
      recipients: [recipient],
      message,
    }),
    signal: AbortSignal.timeout(15000),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success === false) {
    const error = new Error("TextBee rejected the SMS request.");
    error.status = response.status;
    throw error;
  }
  return payload;
}
