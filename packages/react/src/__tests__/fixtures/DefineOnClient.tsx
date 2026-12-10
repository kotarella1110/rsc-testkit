"use client";

export function DefineOnClient() {
  return (
    <>
      <p>client both: {RSC_TESTKIT_DEFINE_BOTH}</p>
      <p>client side: {RSC_TESTKIT_DEFINE_SIDE}</p>
    </>
  );
}
