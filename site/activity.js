// A post powers a builder's aura for 48 hours.
export function activity(at, now = Date.now()) {
  const hours = (now - Date.parse(at)) / 3600000;
  return hours < 24 ? "bright" : hours < 48 ? "fading" : "quiet";
}
