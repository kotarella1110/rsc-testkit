import "../unstable/pluginRscGlobals.ts";
import {
  createFromReadableStream,
  encodeReply,
  setServerCallback,
} from "@vitejs/plugin-rsc/react/browser";
import { act, render, type RenderOptions, type RenderResult } from "@testing-library/react";
import { expect } from "vitest";
import {
  Component,
  Suspense,
  startTransition,
  use,
  useState,
  type ComponentType,
  type ReactElement,
  type ReactNode,
} from "react";
import type { RequestContext } from "../../index.tsx";
import { PACKAGE_NAME } from "../shared/constants.ts";
import { runOnServer } from "../shared/serverScope.ts";
import type { RenderRequest } from "../rsc/entry.ts";
import type { ActionResult, RscCall } from "../shared/types.ts";
import { loadClientHooks } from "./clientHooks.ts";
import { waitForClientModules } from "./clientModules.ts";
import { startRenderProfile } from "./profile.ts";
import { getServerRef, serverRefOf, type ServerRef } from "./serverRefs.ts";
import { getProvided, state, type Unit } from "./state.ts";
import { getUnit, importServerModule } from "./unit.ts";

export interface RenderServerOptions extends Omit<RenderOptions, "queries" | "hydrate"> {
  request?: RequestContext;
  streaming?: boolean | { fallback?: ReactNode };
}

export interface RenderServerResult extends Omit<RenderResult, "rerender"> {
  // Without options, the request of the previous render is kept
  rerender: (ui: ReactElement, options?: { request?: RequestContext }) => Promise<void>;
  refresh: () => Promise<void>;
}

type Payload = { root: ReactNode };
type SerializedActionResult = ActionResult & {
  digest?: string;
  root?: ReactNode;
};

class CaptureError extends Component<
  { onError: (error: unknown) => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    this.props.onError(error);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

async function buffered(stream: ReadableStream<Uint8Array>) {
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
}

async function loadExport(ref: ServerRef) {
  const mod = await importServerModule(ref.specifier, ref.importer);
  if (!(ref.name in mod)) {
    throw new Error(
      `[${PACKAGE_NAME}] ${ref.specifier} has no export named ${ref.name}. Check the import name.`,
    );
  }
  return mod[ref.name];
}

// Non-component values such as generateMetadata are also passed as the real server value when imported with { env: "react-server" }
async function resolveServerRefs(props: object) {
  const entries = await Promise.all(
    Object.entries(props).map(async ([key, value]) => {
      const ref = serverRefOf(value);
      return [key, ref ? await loadExport(ref) : value] as const;
    }),
  );
  return Object.fromEntries(entries);
}

async function loadComponent(ref: ServerRef) {
  const component = await loadExport(ref);
  if (typeof component !== "function") {
    throw new Error(
      `[${PACKAGE_NAME}] ${ref.name} exported from ${ref.specifier} is not a component. Pass a component element to renderServer().`,
    );
  }
  return component as ComponentType<object>;
}

// An error sent as a value carries no digest, so restore the one added on the rsc side
function actionError({ error, digest }: SerializedActionResult) {
  if (digest && error && typeof error === "object" && !("digest" in error))
    Object.assign(error, { digest });
  return error;
}

// encodeReply builds the body with the test side's FormData and File, which the server side's FormData would turn into strings
function toServerBody(body: string | FormData) {
  if (typeof body === "string") return body;
  return runOnServer(async () => {
    const serverBody = new FormData();
    for (const [key, value] of body) {
      serverBody.append(
        key,
        typeof value === "string"
          ? value
          : new File([await value.arrayBuffer()], value.name, {
              type: value.type,
              lastModified: value.lastModified,
            }),
      );
    }
    return serverBody;
  });
}

async function callAction(unit: Unit, id: string, args: unknown[], request: RenderRequest) {
  const stream = await unit.entry.callAction(
    { ...request, actionId: id, body: await toServerBody(await encodeReply(args)) },
    unit.hooks,
  );
  const result = await createFromReadableStream<SerializedActionResult>(await buffered(stream));
  await waitForClientModules();
  return result;
}

class RenderAbandoned extends Error {}

// A test that times out leaves its renderServer() running, and a test that does not wait for router.refresh() or a
// Server Action leaves that running. Stopping them here keeps them from rendering into the document, adding to the
// records, or replacing the Server Action callback, of the tests that follow
export function abandonPendingRenders() {
  for (const pendingRender of state.pendingRenders) pendingRender.abandoned = true;
  state.pendingRenders.clear();
}

export function renderServer(
  ui: ReactElement,
  options: RenderServerOptions = {},
): Promise<RenderServerResult> {
  const tracked = { abandoned: false };
  state.pendingRenders.add(tracked);
  return renderServerUntilAbandoned(tracked, ui, options).then(
    (result) => result,
    (error: unknown) => {
      // Nobody awaits an abandoned render any more, so rejecting would only report an unhandled rejection
      if (error instanceof RenderAbandoned) return new Promise<never>(() => {});
      throw error;
    },
  );
}

async function renderServerUntilAbandoned(
  tracked: { abandoned: boolean },
  ui: ReactElement,
  options: RenderServerOptions,
): Promise<RenderServerResult> {
  const stopIfAbandoned = () => {
    if (tracked.abandoned) throw new RenderAbandoned();
  };
  const { streaming = false, ...renderOptions } = options;
  let { request } = options;
  const fallback = typeof streaming === "object" ? streaming.fallback : null;
  // Without the plugin nothing transforms the imports, and getServerRef would blame the import syntax instead
  getProvided();
  let target = { ref: getServerRef(ui), props: ui.props as object };
  const hooks = await loadClientHooks();
  hooks.checkRootProps(target.props, request);
  const profile = startRenderProfile({
    file: expect.getState().testPath,
    test: expect.getState().currentTestName,
  });
  const unit = await getUnit();
  stopIfAbandoned();
  profile.mark("prepared");
  const renderKey = {};

  async function renderRequest(call: RscCall): Promise<RenderRequest> {
    const [component, props] = await Promise.all([
      loadComponent(target.ref),
      resolveServerRefs(target.props),
    ]);
    return { component, props, request, call };
  }

  async function requestFlight(streamed: boolean) {
    const flightRequest = await renderRequest({ phase: "render", renderKey });
    stopIfAbandoned();
    profile.mark("loaded");
    const flight = await unit.entry.renderFlight(flightRequest, unit.hooks);
    // root can be a lazy Flight chunk (a thenable). Returning it from then() would unwrap it into the Promise, so only wrap it
    const pending = Promise.resolve(
      createFromReadableStream<Payload>(streamed ? flight : await buffered(flight)),
    );
    if (streamed) return pending;
    const payload = await pending;
    profile.mark("flight");
    await waitForClientModules();
    profile.mark("client");
    return payload;
  }

  // An error boundary of the adapter between the root and Root can remount Root, which must then show the last payload
  // rather than the first
  let latest!: Promise<Payload> | Payload;
  let setPayload: ((payload: Payload) => void) | undefined;
  function showLatest(payload: Payload) {
    latest = payload;
    setPayload?.(payload);
  }
  async function show(payload: Payload) {
    stopIfAbandoned();
    await act(async () => startTransition(() => showLatest(payload)));
  }
  async function refresh() {
    await show(await requestFlight(false));
  }
  // Adapters call this from the rendered tree without awaiting it (router.refresh()), so a refresh the test ended
  // before is dropped rather than reported as an unhandled rejection
  async function refreshFromTree() {
    await refresh().catch((error: unknown) => {
      if (!(error instanceof RenderAbandoned)) throw error;
    });
  }

  stopIfAbandoned();
  async function runAction(id: string, args: unknown[]) {
    const actionRequest = await renderRequest({ phase: "action", renderKey });
    stopIfAbandoned();
    const result = await callAction(unit, id, args, actionRequest);
    if ("root" in result) await show({ root: result.root });
    if ("error" in result) throw hooks.mapError(actionError(result), "action");
    return result.returnValue;
  }
  setServerCallback((id: string, args: unknown[]) =>
    runAction(id, args).catch((error: unknown) => {
      // The component that called the Action is gone with the test, so settling would only report an unhandled rejection
      if (error instanceof RenderAbandoned) return new Promise<never>(() => {});
      throw error;
    }),
  );

  latest = await requestFlight(!!streaming);
  stopIfAbandoned();

  function Root() {
    const [payload, set] = useState(() => latest);
    setPayload = set;
    return (payload instanceof Promise ? use(payload) : payload).root;
  }

  let result!: RenderResult;
  let caught: { error: unknown } | undefined;
  function throwIfCaught() {
    if (caught) throw hooks.mapError(caught.error, "render");
  }
  // The same element types on every call, so a rerender with another request keeps the state of Root
  const tree = () => (
    <CaptureError onError={(error) => (caught = { error })}>
      <Suspense fallback={fallback}>
        {hooks.wrapUI(<Root />, request, { refresh: refreshFromTree })}
      </Suspense>
    </CaptureError>
  );
  // React does not resume a Suspense boundary that suspends inside RTL's synchronous act, so use the async act
  await act(async () => {
    result = render(tree(), renderOptions);
  });
  profile.end();
  throwIfCaught();

  return {
    ...result,
    async rerender(nextUi: ReactElement, nextOptions?: { request?: RequestContext }) {
      const nextTarget = { ref: getServerRef(nextUi), props: nextUi.props as object };
      const nextRequest = nextOptions && "request" in nextOptions ? nextOptions.request : request;
      hooks.checkRootProps(nextTarget.props, nextRequest);
      target = nextTarget;
      if (nextRequest === request) {
        await refresh();
      } else {
        request = nextRequest;
        const payload = await requestFlight(false);
        await act(async () => {
          result.rerender(tree());
          startTransition(() => showLatest(payload));
        });
      }
      throwIfCaught();
    },
    async refresh() {
      await refresh();
      throwIfCaught();
    },
  };
}
