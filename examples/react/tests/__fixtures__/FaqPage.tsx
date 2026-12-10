import { Accordion } from "./Accordion.tsx";

async function ShippingAnswer() {
  const days = await Promise.resolve(3);
  return <p>Orders ship within {days} days.</p>;
}

export function FaqPage() {
  return (
    <main>
      <Accordion title="Shipping">
        <ShippingAnswer />
      </Accordion>
    </main>
  );
}
