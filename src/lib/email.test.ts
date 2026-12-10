import { describe, expect, it, vi, afterEach } from "vitest";
import { sendInvitationEmail, sendPasswordResetEmail } from "./email";

describe("email (sin RESEND_API_KEY)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("enmascara el correo destino en los avisos de consola cuando falta RESEND_API_KEY", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    await sendInvitationEmail("secret.person@uni.cl", "Org", "http://localhost/invite/abc");
    await sendPasswordResetEmail("secret.person@uni.cl", "http://localhost/reset/abc");

    expect(warn).toHaveBeenCalledTimes(2);
    for (const call of warn.mock.calls) {
      const joined = call.join(" ");
      expect(joined).not.toContain("secret.person@uni.cl");
      expect(joined).toContain("s***@uni.cl");
    }
  });
});
