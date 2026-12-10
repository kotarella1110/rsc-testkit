// Stands in for a browser analytics SDK that a Client Component calls
export function track(event: string) {
  navigator.sendBeacon("https://analytics.example.com", event);
}
