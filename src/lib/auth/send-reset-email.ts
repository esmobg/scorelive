/** Deliver reset links via Resend without leaking recovery credentials to logs. */

export type ResetEmailResult =
  | { channel: "resend"; ok: true }
  | { channel: "resend"; ok: false; error: string }
  | { channel: "disabled"; ok: false };

function resendConfig(): { apiKey: string; from: string } | null {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.RESEND_FROM_EMAIL?.trim() ||
    process.env.RESEND_FROM?.trim() ||
    process.env.EMAIL_FROM?.trim() ||
    "";
  if (!apiKey || !from) {
    return null;
  }
  return { apiKey, from };
}

export async function sendPasswordResetEmail(input: {
  to: string;
  username: string;
  resetUrl: string;
}): Promise<ResetEmailResult> {
  const config = resendConfig();
  if (!config) {
    return { channel: "disabled", ok: false };
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(8_000),
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: config.from,
        to: [input.to],
        subject: "ScoreLive password reset",
        text: [
          `Hi ${input.username},`,
          "",
          "Use this link to reset your ScoreLive password (valid for 1 hour):",
          input.resetUrl,
          "",
          "If you did not request this, you can ignore this email.",
        ].join("\n"),
      }),
    });
    if (!response.ok) {
      // Neither provider response bodies nor request details belong in logs.
      console.warn("[scorelive-password-reset-resend] HTTP status:", response.status);
      return { channel: "resend", ok: false, error: `http_${response.status}` };
    }
    return { channel: "resend", ok: true };
  } catch {
    console.warn("[scorelive-password-reset-resend] Delivery request failed.");
    return { channel: "resend", ok: false, error: "network" };
  }
}

/** True when Resend delivery is configured (not whether a user has email). */
export function isResendConfigured(): boolean {
  return resendConfig() !== null;
}
