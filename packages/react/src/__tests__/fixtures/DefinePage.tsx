import { DefineOnClient } from "./DefineOnClient.tsx";

export function DefinePage() {
  return (
    <>
      <p>server both: {RSC_TESTKIT_DEFINE_BOTH}</p>
      <p>server side: {RSC_TESTKIT_DEFINE_SIDE}</p>
      <p>server env: {process.env.RSC_TESTKIT_TEST_ENV}</p>
      <DefineOnClient />
    </>
  );
}
