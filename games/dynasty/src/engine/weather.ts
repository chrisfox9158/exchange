// The day's weather. In the race test it changes how the race looks and sounds, not who wins.
export type Weather = 'clear' | 'overcast' | 'fog' | 'light' | 'heavy';

export const WEATHER: { id: Weather; name: string }[] = [
  { id: 'clear', name: 'Clear' },
  { id: 'overcast', name: 'Overcast' },
  { id: 'fog', name: 'Fog' },
  { id: 'light', name: 'Light rain' },
  { id: 'heavy', name: 'Heavy rain' },
];
export const weatherName = (w: Weather) => WEATHER.find((x) => x.id === w)!.name;
