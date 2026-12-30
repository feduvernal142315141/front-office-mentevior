import { describe, expect, it } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { OtpStep } from "../OtpStep"

const props = {
  email: "person@example.invalid",
  challenge: {
    otpSent: true,
    otpChallengeId: "challenge",
    otpExpiresIn: new Date(Date.now() + 300_000).toISOString(),
    otpLength: 6,
    resendCooldownSeconds: 0,
  },
  attemptsLeft: 3,
  error: null,
  notice: null,
  isSubmitting: false,
  rememberDevice: false,
  onSubmit: () => {},
  onResend: () => {},
  onBack: () => {},
  onRememberDeviceChange: () => {},
}

describe("OTP security feedback", () => {
  it("informs a locked user that an administrator must reactivate the account", () => {
    const html = renderToStaticMarkup(createElement(OtpStep, { ...props, attemptsLeft: 0 }))
    expect(html).toContain("Contact an administrator to reactivate it")
  })

  it("shows a countdown when the server reports a resend lock", () => {
    const challenge = { ...props.challenge, otpResendsLeft: 0, otpResendLockedUntil: new Date(Date.now() + 600_000).toISOString() }
    const html = renderToStaticMarkup(createElement(OtpStep, { ...props, challenge }))
    expect(html).toContain("You have used all resend attempts")
    expect(html).toMatch(/<button\b[^>]*disabled[^>]*>Resend code/)
  })
})
