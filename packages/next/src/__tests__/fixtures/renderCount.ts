const counter = { renders: 0 };

export function countRender() {
  counter.renders += 1;
  return counter.renders;
}
