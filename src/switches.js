/*
 * The extra controls in the cab. Each one is a switch: press once for on, again for off.
 * `note` and `offNote` say what that means for the driver, and are shown every time the switch is pressed.
 * The five that change how the truck drives are handed to the physics as part of the input (see Truck.step).
 */
const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const SWITCHES = [
  { id: 'engine', key: 'I', label: 'Engine', on: 'Engine running', off: 'Engine off', note: 'Ready to pull again', offNote: 'Nothing pulls until you start it again', icon: svg('<path d="M12 3v8"/><path d="M7 6.200a7.500 7.500 0 1 0 10 0"/>') },
  { id: 'lights', key: 'L', label: 'Lights', on: 'Headlights on', off: 'Headlights off', icon: svg('<path d="M11 5c-5 0-8 3-8 7s3 7 8 7c2-4 2-10 0-14z"/><path d="M15.500 7h5M16.200 12H21M15.500 17h5"/>') },
  { id: 'hazard', key: 'B', label: 'Hazard', on: 'Hazard lights on', off: 'Hazard lights off', icon: svg('<path d="M12 3.500 21.500 20h-19z"/><path d="M12 9.500 16 17H8z"/>') },
  { id: 'wipers', key: 'N', label: 'Wipers', on: 'Wipers on', off: 'Wipers off', note: 'Clears the glass in the cabin view', offNote: 'Rain and snow stay on the cabin glass', icon: svg('<path d="M2.500 9.500C8 4.500 16 4.500 21.500 9.500L17 16q-5-3-10 0z"/><path d="M12 20 8 9"/>') },
  { id: 'park', key: 'X', label: 'Park', on: 'Parking brake on', off: 'Parking brake off', note: 'Holds the truck on any slope', offNote: 'The truck is free to roll', icon: svg('<circle cx="12" cy="12" r="6.500"/><path d="M10.300 15V9h2.200a1.800 1.800 0 0 1 0 3.600h-2.200M3.800 6.500a10 10 0 0 0 0 11M20.200 6.500a10 10 0 0 1 0 11"/>') },
  { id: 'retard', key: 'V', label: 'Exhaust', on: 'Exhaust brake on', off: 'Exhaust brake off', note: 'Lift off GO and the engine slows you down the hill', offNote: 'The truck rolls more freely when you lift off GO', icon: svg('<path d="M3 5l13 9M3 5v5M16 14l-4.500.3M16 14l-1.500-4.200"/><path d="M3 19h18"/><path d="M19 5v6"/>') },
  { id: 'low', key: 'G', label: 'Low', on: 'Low range', off: 'High range', note: 'A strong, steady crawl. It will not run away downhill', offNote: 'Full speed again, but it can run away downhill', icon: svg('<path d="M3 20 21 9v11z"/><path d="M4 11l5-3.500M9 7.500l-3.200-.2M9 7.500 8 10.500"/>') },
  { id: 'lock', key: 'T', label: 'Diff lock', on: 'Diff lock on', off: 'Diff lock off', note: 'Pulls through mud and ice, but turns wider', offNote: 'Turns tighter, but pulls less in mud and ice', icon: svg('<path d="M4 4v6M4 14v6M20 4v6M20 14v6M4 7h16M4 17h16M12 7v10"/><rect x="9" y="10" width="6" height="4.500" fill="currentColor"/>') },
];
export const freshSwitches = (night) => ({ engine: true, lights: !!night, hazard: false, wipers: false, park: false, retard: false, low: false, lock: false });
/** Adds the switches to what the driver's hands and feet are doing. */
export function wire(inp, sw) {
  inp.hand ||= sw.park;
  inp.off = !sw.engine; inp.retard = sw.retard; inp.low = sw.low; inp.lock = sw.lock;
  return inp;
}
