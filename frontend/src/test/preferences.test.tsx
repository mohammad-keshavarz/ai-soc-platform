import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import "@/i18n";
import i18n from "@/i18n";
import { PreferencesProvider, usePreferences } from "@/contexts/AppContext";

function LocaleControls() {
  const { locale, setLocale } = usePreferences();
  return (
    <div>
      <span data-testid="locale">{locale}</span>
      <button onClick={() => setLocale("fa")}>switch-far</button>
      <button onClick={() => setLocale("en")}>switch-en</button>
    </div>
  );
}

function renderPreferences() {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <PreferencesProvider>
        <LocaleControls />
      </PreferencesProvider>
    </QueryClientProvider>,
  );
}

describe("preferences language synchronization", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("updates the i18next language when switching to Persian", async () => {
    renderPreferences();

    expect(screen.getByTestId("locale")).toHaveTextContent("en");
    fireEvent.click(screen.getByText("switch-far"));

    await waitFor(() => expect(i18n.language).toBe("fa"));
    expect(screen.getByTestId("locale")).toHaveTextContent("fa");
    expect(document.documentElement.lang).toBe("fa");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("updates the i18next language when switching back to English", async () => {
    renderPreferences();

    fireEvent.click(screen.getByText("switch-far"));
    await waitFor(() => expect(i18n.language).toBe("fa"));

    fireEvent.click(screen.getByText("switch-en"));
    await waitFor(() => expect(i18n.language).toBe("en"));
    expect(screen.getByTestId("locale")).toHaveTextContent("en");
    expect(document.documentElement.lang).toBe("en");
    expect(document.documentElement.dir).toBe("ltr");
  });
});
