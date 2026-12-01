import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import "@/i18n";
import { LogoLockup, LogoMark } from "@/components/layout/Logo";

describe("official branding", () => {
  it("renders the unmodified mark for light theme", () => {
    render(<LogoMark size={32} />);
    const img = screen.getByRole("img", { name: /AI SOC Platform/i });
    expect(img).toHaveAttribute("src", "/branding/logo-mark.png");
    expect(img).toHaveAttribute("width", "32");
  });

  it("renders a dark-theme variant on dark surfaces", () => {
    render(<LogoMark onDark />);
    expect(screen.getByRole("img", { name: /AI SOC Platform/i })).toHaveAttribute("src", "/branding/logo-mark-dark.png");
  });

  it("renders the lockup with product name", () => {
    render(<LogoLockup />);
    expect(screen.getByText(/AI SOC PLATFORM/i)).toBeInTheDocument();
    expect(screen.getByText(/Security Operations/i)).toBeInTheDocument();
  });

  it("renders the localized branding subtitle", () => {
    render(<LogoLockup />);
    expect(screen.getByText("APA Center, Payame Noor University")).toBeInTheDocument();
  });
});
