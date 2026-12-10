"use client";
import { createElement, useState } from "react";

export function Toggle() {
  const [on, setOn] = useState(false);
  return createElement("button", { onClick: () => setOn(!on) }, `toggle: ${on ? "on" : "off"}`);
}
