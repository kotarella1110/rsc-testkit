import { ActionButton } from "./ActionButton.tsx";
import { failOnSubmit, moveAwayOnSubmit, refreshPage } from "./actions.ts";
import { countRender } from "./renderCount.ts";
import { SubmitForm } from "./SubmitForm.tsx";

export function FormActionPage({ outcome }: { outcome: "redirect" | "fail" }) {
  return (
    <main>
      <p>renders: {countRender()}</p>
      <ActionButton label="refresh" action={refreshPage} />
      <SubmitForm action={outcome === "redirect" ? moveAwayOnSubmit : failOnSubmit} />
    </main>
  );
}
