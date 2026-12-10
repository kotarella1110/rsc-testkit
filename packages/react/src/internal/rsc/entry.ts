import { decodeReply, loadServerAction, renderToReadableStream } from "@vitejs/plugin-rsc/rsc";
import { createElement, type ComponentType } from "react";
import { digestOf } from "../shared/digest.ts";
import { runOnServer } from "../shared/serverScope.ts";
import { requestContextStorage } from "./context.ts";
import type { ActionResult, RenderAfterAction, RscCall, ServerHooks } from "../shared/types.ts";

export type RenderRequest = {
  component: ComponentType<object>;
  props: object;
  request: unknown;
  call: RscCall;
};

export type ActionRequest = RenderRequest & {
  actionId: string;
  body: string | FormData;
};

function toDigest(error: unknown, hooks: ServerHooks) {
  for (const onError of hooks.onError) {
    const digest = onError(error);
    if (digest !== undefined) return digest;
  }
  return digestOf(error);
}

function withRequest<T>(
  request: unknown,
  call: RscCall,
  hooks: ServerHooks,
  run: () => T | Promise<T>,
): Promise<T> {
  const wrapped = hooks.wrapRequest.reduceRight<() => Promise<T>>(
    (next, wrap) => () => wrap(request, next, call),
    async () => run(),
  );
  return runOnServer(() => requestContextStorage.run(request, wrapped));
}

export function renderFlight(render: RenderRequest, hooks: ServerHooks) {
  return withRequest(render.request, render.call, hooks, () =>
    renderToReadableStream(
      { root: createElement(render.component, render.props) },
      { onError: (error: unknown) => toDigest(error, hooks) },
    ),
  );
}

const renderDirectly: RenderAfterAction = (render) => render();

// Render only when every adapter agrees. Earlier adapters wrap the later ones
async function prepareRenderAfterAction(
  result: ActionResult,
  call: RscCall,
  hooks: ServerHooks,
): Promise<RenderAfterAction | false> {
  let wrap = renderDirectly;
  for (const prepare of hooks.prepareRenderAfterAction) {
    const inner = await prepare(result, call);
    if (!inner) return false;
    const outer = wrap;
    wrap = (render) => outer(() => inner(render));
  }
  return wrap;
}

// The Action result and the re-rendered page go out in one Flight response within the same request, as plugin-rsc's examples and Next.js do
export function callAction(action: ActionRequest, hooks: ServerHooks) {
  return withRequest(action.request, action.call, hooks, async () => {
    const run = (await loadServerAction(action.actionId)) as (...args: unknown[]) => unknown;
    const args = await decodeReply(action.body);
    let result: ActionResult & { digest?: string };
    try {
      result = { returnValue: await run(...args) };
    } catch (error) {
      // onError of renderToReadableStream is not called for errors sent as values, so add the digest here
      result = { error, digest: toDigest(error, hooks) };
    }
    const renderPage = await prepareRenderAfterAction(result, action.call, hooks);
    const onError = (error: unknown) => toDigest(error, hooks);
    if (!renderPage) return renderToReadableStream(result, { onError });
    return renderPage(() =>
      renderToReadableStream(
        { ...result, root: createElement(action.component, action.props) },
        { onError },
      ),
    );
  });
}
