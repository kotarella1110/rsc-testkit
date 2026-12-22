import { afterEach, describe, expect, test } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderServer } from "@rsc-testkit/react";
import {
  getLastNextAction,
  getNextNavigations,
  getNextRequests,
  NextHttpError,
} from "@rsc-testkit/next";
import { afterLog } from "./__tests__/fixtures/afterLog.ts";
import { nextIsAtLeast } from "./__tests__/nextVersion.ts";
import { CookiePage } from "./__tests__/fixtures/CookiePage.tsx" with { env: "react-server" };
import { FormActionPage } from "./__tests__/fixtures/FormActionPage.tsx" with {
  env: "react-server",
};

afterEach(() => {
  afterLog.length = 0;
});

async function click(label: string) {
  await userEvent.click(screen.getByRole("button", { name: label }));
  return screen.findByRole("status", { name: label });
}

function rendersShown() {
  return Number(screen.getByText(/^renders: /).textContent?.slice(9));
}

describe("Cookie", () => {
  test("cookies().set in an Action becomes a Set-Cookie of the response and is visible in the re-render", async () => {
    await renderServer(<CookiePage />, {
      request: { cookies: { theme: "light" } },
    });
    expect(screen.getByText("theme: light")).toBeInTheDocument();
    expect(await click("set")).toHaveTextContent("set");
    expect(await screen.findByText("theme: dark")).toBeInTheDocument();
    expect(getLastNextAction()?.setCookies).toEqual([
      expect.objectContaining({
        name: "theme",
        value: "dark",
        path: "/",
        httpOnly: true,
      }),
    ]);
    expect(getLastNextAction()?.rerendered).toBe(true);
  });

  test("a cookie set by an Action reaches the next Action of the same renderServer", async () => {
    await renderServer(<CookiePage />);
    await click("set");
    expect(await click("read")).toHaveTextContent("dark");
  });

  test("cookies().delete in an Action shows an empty value in the re-render, as in Next.js, and is gone afterwards", async () => {
    const view = await renderServer(<CookiePage />, {
      request: { cookies: { theme: "light" } },
    });
    await click("delete");
    await waitFor(() => expect(screen.getByText(/^theme:/)).toHaveTextContent(/^theme:$/));
    expect(getLastNextAction()?.setCookies).toEqual([
      expect.objectContaining({ name: "theme", value: "" }),
    ]);
    await view.refresh();
    expect(screen.getByText("theme: none")).toBeInTheDocument();
  });

  test("cookies() also reads the cookie header of request.headers", async () => {
    await renderServer(<CookiePage />, {
      request: { headers: { cookie: "theme=blue" } },
    });
    expect(screen.getByText("theme: blue")).toBeInTheDocument();
  });

  test("Set-Cookie does not carry over to another renderServer", async () => {
    await renderServer(<CookiePage />);
    await click("set");
    await renderServer(<CookiePage />);
    expect(screen.getAllByText(/^theme: /).at(-1)).toHaveTextContent("theme: none");
  });

  test("cookies().set during render throws, as in Next.js", async () => {
    await expect(renderServer(<CookiePage mode="set" />)).rejects.toThrow(
      /Cookies can only be modified in a Server Action or Route Handler/,
    );
  });
});

describe("re-rendering", () => {
  test("does not re-render after an Action without revalidation", async () => {
    await renderServer(<CookiePage />);
    const before = rendersShown();
    expect(await click("read")).toHaveTextContent("none");
    expect(rendersShown()).toBe(before);
    expect(getLastNextAction()?.rerendered).toBe(false);
  });

  test("re-renders after an Action that calls revalidatePath or revalidateTag and records the arguments", async () => {
    await renderServer(<CookiePage />);
    const before = rendersShown();
    await click("revalidate");
    await waitFor(() => expect(rendersShown()).toBe(before + 1));
    expect(getLastNextAction()).toMatchObject({
      rerendered: true,
      refreshed: false,
      revalidatedPaths: [{ path: "/items" }, { path: "/items/[id]", type: "page" }],
      revalidatedTags: ["items"],
    });
  });

  test("re-renders after an Action that calls refresh()", async () => {
    await renderServer(<CookiePage />);
    const before = rendersShown();
    await click("refresh");
    await waitFor(() => expect(rendersShown()).toBe(before + 1));
    expect(getLastNextAction()).toMatchObject({
      refreshed: true,
      rerendered: true,
      revalidatedPaths: [],
    });
  });

  test("revalidatePath during render throws, as in Next.js", async () => {
    await expect(renderServer(<CookiePage mode="revalidate" />)).rejects.toThrow(
      nextIsAtLeast("16.4.0")
        ? /revalidatePath\("\/items"\)` can't be called during render/
        : /used "revalidatePath \/items" during render which is unsupported/,
    );
  });

  test("getNextRequests lists renders and Actions in order, resets per test, and renders after an Action in the Action's request", async () => {
    expect(getNextRequests()).toEqual([]);
    await renderServer(<CookiePage />);
    await click("revalidate");
    expect(getNextRequests().map((request) => request.phase)).toEqual(["render", "action"]);
  });

  test("notFound() in an Action reaches the caller and re-renders the page, as in Next.js", async () => {
    await renderServer(<CookiePage />);
    const before = rendersShown();
    expect(await click("not found")).toHaveTextContent("NextHttpError 404");
    await waitFor(() => expect(rendersShown()).toBe(before + 1));
  });

  test("re-renders after an Action error only when it revalidated", async () => {
    await renderServer(<CookiePage />);
    const before = rendersShown();
    expect(await click("fail")).toHaveTextContent("Error");
    expect(rendersShown()).toBe(before);
    await click("fail after revalidate");
    await waitFor(() => expect(rendersShown()).toBe(before + 1));
  });
});

describe("redirect", () => {
  test("redirect() in an Action is a push, reaches the caller marked handled as with Next's router, and does not re-render", async () => {
    await renderServer(<CookiePage />);
    const before = rendersShown();
    expect(await click("redirect")).toHaveTextContent("NextRedirectError 307 push handled");
    expect(getNextNavigations()).toEqual([{ type: "push", url: "/moved", scroll: true }]);
    expect(rendersShown()).toBe(before);
  });

  test("redirect() in a form action keeps the page and remounts it, as Next's RedirectBoundary does", async () => {
    await renderServer(<FormActionPage outcome="redirect" />);
    const input = screen.getByRole("textbox", { name: "text" });
    await userEvent.clear(input);
    await userEvent.type(input, "typed");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(screen.getByRole("textbox", { name: "text" })).toHaveValue("hello"));
    expect(getNextNavigations()).toEqual([{ type: "push", url: "/moved", scroll: true }]);
  });

  test("the page remounted after redirect() in a form action shows the last render", async () => {
    await renderServer(<FormActionPage outcome="redirect" />);
    const before = rendersShown();
    await click("refresh");
    await waitFor(() => expect(rendersShown()).toBe(before + 1));
    await userEvent.type(screen.getByRole("textbox", { name: "text" }), "!");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(screen.getByRole("textbox", { name: "text" })).toHaveValue("hello"));
    expect(rendersShown()).toBe(before + 1);
  });

  test("an error other than a redirect in a form action still fails the render", async () => {
    const view = await renderServer(<FormActionPage outcome="fail" />);
    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(screen.queryByRole("main")).not.toBeInTheDocument());
    await expect(view.refresh()).rejects.toThrow("action failed");
  });

  test("redirect() in an Action does not re-render even after revalidatePath, as in Next.js", async () => {
    await renderServer(<CookiePage />);
    const before = rendersShown();
    expect(await click("redirect after revalidate")).toHaveTextContent(
      "NextRedirectError 307 push handled",
    );
    expect(rendersShown()).toBe(before);
  });
});

describe("after", () => {
  test("after() in a render runs once the Flight response is sent", async () => {
    await renderServer(<CookiePage mode="after" />);
    await getNextRequests()[0].after;
    expect(afterLog).toEqual(["render"]);
  });

  test("after() in an Action reads the Action's cookies()", async () => {
    await renderServer(<CookiePage />, {
      request: { cookies: { theme: "light" } },
    });
    await click("after");
    await getLastNextAction()?.after;
    expect(afterLog).toEqual(["action:light"]);
  });

  test("after rejects when an after() callback throws", async () => {
    await renderServer(<CookiePage />);
    await click("fail after");
    await expect(getLastNextAction()?.after).rejects.toThrow("after failed");
  });
});

describe("forbidden・unauthorized", () => {
  test("works with experimental.authInterrupts in next.config and becomes a NextHttpError status", async () => {
    await expect(renderServer(<CookiePage mode="forbidden" />)).rejects.toMatchObject({
      name: "NextHttpError",
      status: 403,
    } satisfies Partial<NextHttpError>);
    await expect(renderServer(<CookiePage mode="unauthorized" />)).rejects.toMatchObject({
      status: 401,
    });
  });

  test("checks with toBeForbidden and toBeUnauthorized", async () => {
    await expect(renderServer(<CookiePage mode="forbidden" />)).rejects.toBeForbidden();
    await expect(renderServer(<CookiePage mode="unauthorized" />)).rejects.toBeUnauthorized();
  });

  test("toBeForbidden and toBeUnauthorized fail for other statuses", async () => {
    await expect(renderServer(<CookiePage mode="forbidden" />)).rejects.not.toBeUnauthorized();
    await expect(renderServer(<CookiePage mode="unauthorized" />)).rejects.not.toBeForbidden();
  });
});

describe("getLastNextAction", () => {
  test("is undefined before any Action", async () => {
    await renderServer(<CookiePage />);
    expect(getNextRequests()).toHaveLength(1);
    expect(getLastNextAction()).toBeUndefined();
  });

  test("returns the last Action and never a render", async () => {
    await renderServer(<CookiePage />);
    await click("set");
    await click("refresh");
    await renderServer(<CookiePage />);
    const actions = getNextRequests().filter((r) => r.phase === "action");
    expect(actions).toHaveLength(2);
    expect(getLastNextAction()).toBe(actions[1]);
  });
});
