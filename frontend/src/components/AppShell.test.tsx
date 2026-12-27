import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it } from "vitest";
import { I18nProvider } from "../i18n/I18nProvider";
import { AppShell } from "./AppShell";

afterEach(cleanup);

it.each([
  ["/champions/Darius", false],
  ["/champions/Jade_Garen/", false],
  ["/champions?era=classic", true],
  ["/champions/Darius/unknown", true],
  ["/", true],
  ["/compare", true],
  ["/account", true],
] as const)("sets footer visibility on %s", (path, visible) => {
  render(
    <I18nProvider>
      <MemoryRouter initialEntries={[path]}>
        <AppShell>Page content</AppShell>
      </MemoryRouter>
    </I18nProvider>,
  );
  expect(Boolean(screen.queryByRole("contentinfo"))).toBe(visible);
  expect(screen.getByRole("main").textContent).toBe("Page content");
});
