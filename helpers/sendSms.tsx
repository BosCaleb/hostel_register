/**
 * BACKEND ONLY. Single outbound SMS.
 *
 * The provider is chosen by the `sms_provider` row in app_settings so it can be
 * switched from the admin screen without a code change. Provider credentials
 * always come from environment variables (connect them as an external resource)
 * and are never stored in the database.
 *
 * 'simulated' is the default: the message is composed and logged in full and
 * recorded in sms_messages, but nothing leaves the building. That keeps the
 * whole pipeline exercisable before a provider account exists.
 */
export type SendSmsResult = {
  status: "sent" | "failed";
  provider: string;
  providerMessageId: string | null;
  error: string | null;
};

const env = process.env as Record<string, string | undefined>;

const requireEnv = (name: string): string => {
  const value = env[name];
  if (!value) {
    throw new Error(
      `SMS provider is configured but ${name} is not set. Connect the provider credentials, then try again.`,
    );
  }
  return value;
};

export const sendSms = async (args: {
  to: string;
  body: string;
  provider: string;
  senderId?: string | null;
}): Promise<SendSmsResult> => {
  const { to, body, provider, senderId } = args;

  try {
    switch (provider) {
      case "simulated": {
        console.log(
          `[sms:simulated] → ${to}\n${body}\n(no provider connected — message recorded, not delivered)`,
        );
        return {
          status: "sent",
          provider: "simulated",
          providerMessageId: `sim_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
          error: null,
        };
      }

      case "twilio": {
        const sid = requireEnv("TWILIO_ACCOUNT_SID");
        const token = requireEnv("TWILIO_AUTH_TOKEN");
        const from = requireEnv("TWILIO_FROM_NUMBER");
        const res = await fetch(
          `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
          {
            method: "POST",
            headers: {
              Authorization: `Basic ${btoa(`${sid}:${token}`)}`,
              "Content-Type": "application/x-www-form-urlencoded",
            },
            body: new URLSearchParams({ To: to, From: from, Body: body }).toString(),
          },
        );
        const payload = (await res.json()) as { sid?: string; message?: string };
        if (!res.ok) {
          return {
            status: "failed",
            provider,
            providerMessageId: null,
            error: payload.message ?? `Twilio returned ${res.status}`,
          };
        }
        return { status: "sent", provider, providerMessageId: payload.sid ?? null, error: null };
      }

      case "bulksms": {
        const tokenId = requireEnv("BULKSMS_TOKEN_ID");
        const tokenSecret = requireEnv("BULKSMS_TOKEN_SECRET");
        const res = await fetch("https://api.bulksms.com/v1/messages", {
          method: "POST",
          headers: {
            Authorization: `Basic ${btoa(`${tokenId}:${tokenSecret}`)}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ to, body, ...(senderId ? { from: senderId } : {}) }),
        });
        const text = await res.text();
        if (!res.ok) {
          return {
            status: "failed",
            provider,
            providerMessageId: null,
            error: `BulkSMS returned ${res.status}: ${text.slice(0, 300)}`,
          };
        }
        const parsed = JSON.parse(text) as { id?: string }[];
        return {
          status: "sent",
          provider,
          providerMessageId: Array.isArray(parsed) ? (parsed[0]?.id ?? null) : null,
          error: null,
        };
      }

      case "clickatell": {
        const apiKey = requireEnv("CLICKATELL_API_KEY");
        const res = await fetch("https://platform.clickatell.com/v1/message", {
          method: "POST",
          headers: {
            Authorization: apiKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messages: [{ channel: "sms", to, content: body, ...(senderId ? { from: senderId } : {}) }],
          }),
        });
        const text = await res.text();
        if (!res.ok) {
          return {
            status: "failed",
            provider,
            providerMessageId: null,
            error: `Clickatell returned ${res.status}: ${text.slice(0, 300)}`,
          };
        }
        const parsed = JSON.parse(text) as { messages?: { apiMessageId?: string }[] };
        return {
          status: "sent",
          provider,
          providerMessageId: parsed.messages?.[0]?.apiMessageId ?? null,
          error: null,
        };
      }

      default:
        return {
          status: "failed",
          provider,
          providerMessageId: null,
          error: `Unknown SMS provider "${provider}". Set sms_provider to simulated, twilio, bulksms or clickatell.`,
        };
    }
  } catch (error) {
    return {
      status: "failed",
      provider,
      providerMessageId: null,
      error: error instanceof Error ? error.message : String(error),
    };
  }
};