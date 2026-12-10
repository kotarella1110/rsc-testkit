const visits: number[] = [];

export async function VisitCounter() {
  visits.push(Date.now());
  return <p>Visited {visits.length} times</p>;
}
