// The seven buildings of a ranch. Each has ten levels, and 0 means it isn't there yet.
export const BUILDINGS = ['track', 'racing', 'breeding', 'vet', 'scouting', 'bunkhouse', 'office'] as const;
export type Building = (typeof BUILDINGS)[number];
export type Levels = Record<Building, number>;

/** Every stable starts with a training track and two barns, and room for the rest. */
export const START: Levels = { track: 1, racing: 1, breeding: 1, vet: 0, scouting: 0, bunkhouse: 0, office: 0 };

/** The levels at which a building looks bigger. They are the levels with a big step in the plan. */
export const GROWS: Record<Building, number[]> = { track: [1, 3, 5, 9], racing: [1, 2, 4, 7, 10], breeding: [1, 3, 6, 8], vet: [1, 3, 7], scouting: [1, 5, 8], bunkhouse: [1, 4, 7], office: [1, 3, 6] };
/** How far along a building looks: 0 for an empty lot, then 1 and up. */
export const stageOf = (b: Building, level: number) => GROWS[b].filter((l) => l <= level).length;
