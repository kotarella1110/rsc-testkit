import type { ReactNode } from "react";
import { SectionTabs } from "../../components/SectionTabs.tsx";

export default function PostsLayout({ children }: { children: ReactNode }) {
  return (
    <section>
      <SectionTabs />
      {children}
    </section>
  );
}
