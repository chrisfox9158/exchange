// The front page. Every year after the first opens with one headline that changes a rule for everyone until the
// next winter. None comes up twice until all of them have. Each rule is applied where the thing itself is worked
// out, by asking `year(st, 'wet')`.
import { pick } from './dice';
import type { TrackId } from './circuit';
import type { Season } from './state';
import type { Weather } from './weather';

export const HEADLINES = ['wet', 'dry', 'tests', 'oil', 'buyer', 'craze', 'slump', 'builders', 'tv', 'riders', 'vets', 'claims', 'babies', 'longshots', 'boom', 'form'] as const;
export type Headline = (typeof HEADLINES)[number];
/** What the camera is on for the front-page photograph. */
export type Photo = { at: 'ranch' } | { at: 'ring' } | { at: 'track'; track: TrackId; weather: Weather };
export interface Story {
  title: string;
  /** The reporter's line or two. */
  lead: string;
  /** The rule, in plain words. */
  means: string;
  photo: Photo;
}

export const OPENING_STORY: Story = {
  title: 'A new season, and the field is wide open',
  lead: 'None of these stables has ever amounted to much. Every one of them says this is the year that changes.',
  means: 'Everyone starts with the same cash and two horses. Ten years from now, the most Legend wins.',
  photo: { at: 'ranch' },
};
export const STORIES: Record<Headline, Story> = {
  wet: { title: 'Almanac says wet, and it means it', lead: 'The last time the creek was this high in January, they ran the Derby in soup.', means: 'Rain is far more likely on every race day this year.', photo: { at: 'track', track: 'magnolia', weather: 'heavy' } },
  dry: { title: 'No rain in sight until Christmas', lead: 'Farmers are worried. Trainers with fast horses and clean boots are not.', means: 'It won’t rain on a single race day this year.', photo: { at: 'track', track: 'sierra', weather: 'clear' } },
  tests: { title: 'Stewards order twice the drug tests', lead: 'Three states have hired new chemists, and the chemists have hired assistants.', means: 'Horses are tested twice as often. Asking for a rival to be tested is free.', photo: { at: 'track', track: 'empire', weather: 'overcast' } },
  oil: { title: 'Oil man puts a million on the Derby', lead: 'He has never owned a horse. He says he likes the hats.', means: 'The Magnolia Derby pays $1,000,000 this year, twice the usual purse.', photo: { at: 'track', track: 'magnolia', weather: 'clear' } },
  buyer: { title: 'Mystery buyer pays full price for anything', lead: 'Agents have been told to bring a checkbook and not to ask questions.', means: 'Any horse you sell on the spot fetches its full worth this year.', photo: { at: 'ring' } },
  craze: { title: 'Everybody wants a foal', lead: 'Dentists, dry cleaners and one bishop are all in the breeding business.', means: 'Horses of 2 and under are worth half as much again. So are the public stallions’ fees.', photo: { at: 'ring' } },
  slump: { title: 'Banks go quiet, and horses go cheap', lead: 'Purses are safe. Nobody can say the same for the price of a yearling.', means: 'Every horse costs, and sells for, 30% less this year.', photo: { at: 'ring' } },
  builders: { title: 'Carpenters looking for work', lead: 'The new highway is finished, and forty crews would like to build you a barn.', means: 'Building costs 25% less, and you can add three levels this year, not two.', photo: { at: 'ranch' } },
  tv: { title: 'Saturday racing goes coast to coast', lead: 'All six main races will be on national television, right after the bowling.', means: 'Winning a main race is worth half as much Legend again.', photo: { at: 'track', track: 'grange', weather: 'clear' } },
  riders: { title: 'Too many riders, not enough rides', lead: 'Two small tracks have closed, and their people are knocking on every barn door.', means: 'Jockeys and trainers ask for 30% less on this Signing Day, and all year.', photo: { at: 'ranch' } },
  vets: { title: 'New vet school opens its doors', lead: 'Two hundred students need the practice. They come with supervision, mostly.', means: 'Vet bills are halved, and injured horses come back in half the time.', photo: { at: 'ranch' } },
  claims: { title: 'Cheap horses, real money', lead: 'The claiming races have found a sponsor who used to run in them, more or less.', means: 'Both claiming races pay three times the purse. The horses still cost $25,000.', photo: { at: 'track', track: 'tidewater', weather: 'overcast' } },
  babies: { title: 'The year of the 2-year-old', lead: 'Breeders asked for bigger races for young horses, and somebody listened.', means: 'Both races for 2-year-olds pay twice the purse and twice the Legend.', photo: { at: 'track', track: 'empire', weather: 'clear' } },
  longshots: { title: 'Track offers a bounty on favorites', lead: 'Management is tired of short prices, and says it will pay to see one beaten.', means: 'Win any race at 5-1 or longer, and the track pays you $50,000 on top.', photo: { at: 'track', track: 'grange', weather: 'overcast' } },
  boom: { title: 'Good times on Main Street', lead: 'Business is up, and every business wants its name on a horse blanket.', means: 'Sponsors pay half as much again this year, up front and at the end.', photo: { at: 'ranch' } },
  form: { title: 'We print everything: a number for every horse', lead: 'This newspaper has hired eleven men with stopwatches. Trainers have complained.', means: 'Everyone can see the real numbers of every horse this year. How good it will get stays a secret.', photo: { at: 'track', track: 'pinelake', weather: 'clear' } },
};
export const storyOf = (st: Season): Story => (st.headline ? STORIES[st.headline] : OPENING_STORY);
/** Whether this is that kind of year. */
export const year = (st: Pick<Season, 'headline'>, h: Headline) => st.headline === h;

/** A new front page. Call it before anything the year changes, such as sponsors or Signing Day. */
export function print(st: Season) {
  let left = HEADLINES.filter((h) => !st.told.includes(h));
  if (!left.length) { st.told = []; left = [...HEADLINES]; }
  st.headline = pick(st, left);
  st.told.push(st.headline);
}

/** How much more the rain is likely in a wet year, in points. */
export const WETTER = 40;
/** What a long shot's owner gets from the track. */
export const BOUNTY = 50_000;
/** Prices of buildings, and levels a year. */
export const CUT = 0.75, MORE_BUILDS = 3;
/** The price of every horse in a slump, and of a young one in a craze. */
export const SLUMP = 0.7, CRAZE = 1.5;
/** What people ask when there are too many of them. */
export const EAGER = 0.7;
/** Legend for the winner of a main race on television. */
export const ON_AIR = 1.5;
export const BOOM = 1.5;
