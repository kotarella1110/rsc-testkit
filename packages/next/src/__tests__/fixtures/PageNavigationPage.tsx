import { PageNavigation } from "./PageNavigation.tsx";

export async function PageNavigationPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { page } = await searchParams;
  return <PageNavigation page={Number(page ?? 1)} />;
}
