import type { Metadata, ResolvingMetadata, ResolvingViewport, Viewport } from "next";
import type { SearchParams } from "./route.ts";

type GenerateProps = {
  params?: Promise<unknown>;
  searchParams?: Promise<SearchParams>;
};

type MetadataOfProps<Props> = {
  // generateMetadata of a page or a layout, imported with { env: "react-server" }
  generate: (props: Props, parent: ResolvingMetadata) => Promise<Metadata> | Metadata;
  // The resolved metadata of the parent segments, which generateMetadata receives as its second argument. Defaults to {}
  parent?: Metadata;
} & Props;

type ViewportOfProps<Props> = {
  generate: (props: Props, parent: ResolvingViewport) => Promise<Viewport> | Viewport;
  parent?: Viewport;
} & Props;

function printed(testId: string, value: unknown) {
  return <pre data-testid={testId}>{JSON.stringify(value)}</pre>;
}

// generateMetadata is not a component, so this server component calls it with the page or layout props and prints
// the result as JSON in data-testid="metadata". Next.js merges the result into the parent metadata; that is not done
export async function MetadataOf<Props extends GenerateProps>({
  generate,
  parent,
  ...props
}: MetadataOfProps<Props>) {
  const resolving = Promise.resolve(parent ?? {}) as unknown as ResolvingMetadata;
  return printed("metadata", await generate(props as unknown as Props, resolving));
}

// The same for generateViewport, printed in data-testid="viewport"
export async function ViewportOf<Props extends GenerateProps>({
  generate,
  parent,
  ...props
}: ViewportOfProps<Props>) {
  const resolving = Promise.resolve(parent ?? {}) as unknown as ResolvingViewport;
  return printed("viewport", await generate(props as unknown as Props, resolving));
}
